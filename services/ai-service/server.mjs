import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {randomBytes} from 'node:crypto';
import {AsyncLocalStorage} from 'node:async_hooks';
import {costLimits,checkUsageBudget,createProviderGuard} from './src/provider-guard.mjs';
import {InputError} from './src/analysis/vision.mjs';
import {LocalVisionError,localCapabilities} from './src/analysis/local-vision.mjs';
import {createAccess} from './src/access.mjs';
import {sharedAccess} from './src/shared-access.mjs';
import {launchSettings} from './src/launch-settings.mjs';
import {createStore,AccountError} from './src/accounts.mjs';
import {telemetry} from './src/telemetry.mjs';
import {createUsageMetrics,priceCatalog} from './src/provider-usage.mjs';
import {ProviderError,providerCapabilities,routingPolicy} from './src/providers.mjs';
import {ExtractionError} from './src/document-extract.mjs';
import {dispatch} from './src/routes/index.mjs';
import {createExecution,executionLimit} from './src/execution.mjs';
import {createWriteLimits} from './src/write-limits.mjs';

const assets=new Map([['/',['index.html','text/html; charset=utf-8']],['/app.js',['app.js','text/javascript; charset=utf-8']],['/style.css',['style.css','text/css; charset=utf-8']]]);
const root=new URL('../../apps/snap-ai-web/mvp/',import.meta.url);
import {RequestError,authenticatedBody,createBodyBudget} from './src/http/request.mjs';

export function createServer({env=process.env,fetchImpl=fetch,rankFetchImpl=fetch,authFetchImpl=fetch,passcode=env.SNAP_ACCESS_CODE||randomBytes(24).toString('hex'),now=Date.now,hourlyLimit,dataDir,storage=env.SNAP_STORAGE||'json',log=env.SNAP_LOG_JSON==='1',logWrite}={}) {
  const settings=launchSettings(env),capacity=executionLimit(env);
  routingPolicy(env);
  const prices=priceCatalog(env),budgets=costLimits(env),guard=createProviderGuard({now}),principal=new AsyncLocalStorage();
  const limit=hourlyLimit??settings.hourlyLimit;
  const accounts=createStore({dir:dataDir,now,storage,key:env.SNAP_DATA_KEY,env});
  let access;try{access=sharedAccess(createAccess({passcode,now,hourlyLimit:limit,accountHourlyLimit:Math.min(limit,settings.accountHourlyLimit)}),accounts,env,{fetchImpl:authFetchImpl,now});}catch(e){accounts.close();throw e;}
  const metrics=telemetry({log,write:logWrite}),providerUsage=createUsageMetrics(env,(provider,delta)=>accounts.providerLedger.record(provider,delta,principal.getStore()));
  const upstreamFetch=fetchImpl;
  // All provider adapters (including the planner) use this one response boundary.
  fetchImpl=async(url,opts)=>{
    const endpoint=new URL(url),provider=({'api.openai.com':'openai','generativelanguage.googleapis.com':'gemini','api.anthropic.com':'claude'})[endpoint.hostname];
    if(!provider)return upstreamFetch(url,opts);
    const model=provider==='gemini'?decodeURIComponent(endpoint.pathname.split('/').at(-1).split(':')[0]):JSON.parse(opts.body).model;
    const price=prices.get(provider+':'+model),owner=principal.getStore();
    checkUsageBudget(accounts.providerLedger.snapshot(),budgets.global,price);
    if(owner)checkUsageBudget(accounts.providerLedger.snapshot(owner),budgets.account,price);
    const finish=guard.begin(provider);
    let response;
    try{response=await upstreamFetch(url,opts);}catch(e){finish('transient');throw e;}
    if(!response.ok){finish(response.status===429||response.status>=500?'transient':'other');return response;}
    return {ok:response.ok,status:response.status,json:async()=>{
      let data;try{data=await response.json();}catch(e){finish('transient');throw e;}
      finish('success');providerUsage.record(provider,model,data);return data;
    }};
  };
  const ledger=accounts.executionLedger;
  try{ledger.recover();}catch(e){accounts.close();throw e;}
  const work=createExecution({limit:capacity,ledger:{admit:(principal,kind)=>ledger.admit(principal,kind,{globalLimit:limit,accountLimit:Math.min(limit,settings.accountHourlyLimit)}),settle:ledger.settle}});
  const writes=access.allowWrite?{allow:access.allowWrite}:createWriteLimits({now}),bodies=createBodyBudget();
  const publicBody=async(req,limit)=>{const body=await bodies.read(req,limit);if(!accounts.ready())throw new RequestError(503,'Account storage unavailable. Contact the operator.');return body;};
  const server=http.createServer({requestTimeout:40000,headersTimeout:10000,maxHeaderSize:16384},async(req,res)=>{
    metrics.attach(req,res);
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' blob: data:; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'self'");
    const json=(status,payload)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(payload));};
    const host=req.headers.host||'';
    if(!/^(?:127\.0\.0\.1|localhost)(?::\d{1,5})?$/.test(host))return json(403,{error:'Local host required.'});
    if(req.headers.origin&&req.headers.origin!=='http://'+host)return json(403,{error:'Cross-origin request rejected.'});
    if(req.headers['sec-fetch-site']==='cross-site')return json(403,{error:'Cross-site request rejected.'});
    const path=req.url?.split('?')[0];
    if(req.method==='GET'&&path==='/health')return json(200,{status:'ok',releaseMode:settings.mode,inviteRequired:settings.mode==='closed-beta',visionConfigured:providerCapabilities(env).some(p=>p.vision),localEngines:localCapabilities(env),providers:providerCapabilities(env),documentExtractionConfigured:!!env.SNAP_DOCUMENT_PYTHON});
    if(req.method==='GET'&&path==='/ready')return json(accounts.ready()?200:503,{status:accounts.ready()?'ready':'unavailable'});
    if(req.method==='GET'&&path==='/metrics')return json(200,{...metrics.snapshot(),execution:work.snapshot(),requestBodies:bodies.snapshot(),storage:accounts.storageStats(),usageLedger:ledger.snapshot(),providerUsage:providerUsage.snapshot(),monthlyProviderUsage:accounts.providerLedger.snapshot(),providerHealth:guard.snapshot()});
    if(req.method==='GET'&&assets.has(path)){
      try{const [file,type]=assets.get(path);const data=await readFile(new URL(file,root));res.writeHead(200,{'Content-Type':type});res.end(data);}catch{json(500,{error:'UI unavailable.'});}return;
    }
    try{
      if(!accounts.ready())return json(503,{error:'Account storage unavailable. Contact the operator.'});
      if(req.method==='POST'&&path==='/api/v1/account/recover'){
        const body=await publicBody(req,4096);
        if(work.busy)return json(409,{error:'Wait for active analysis to finish.'});
        if(!access.allowed())return json(429,{error:'Too many authentication attempts.'});
        const recovered=accounts.recover(body.username,body.recoveryCode,body.newPassword);
        if(!recovered){access.reject();return json(401,{error:'Invalid recovery credentials.'});}
        await access.logoutUser(recovered.id);
        await access.logoutCookie(req.headers.cookie);
        res.setHeader('Set-Cookie','snap_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
        return json(200,{recovered:true});
      }
      if(req.method==='POST'&&path==='/api/v1/account/login'){
        const body=await publicBody(req,4096);
        if(!access.allowed())return json(429,{error:'Too many login attempts. Try later.'});
        const user=accounts.authenticate(body.username,body.password);
        if(!user){access.reject();return json(401,{error:'Invalid username or password.'});}
        const out=await access.issueWithSession(user,req.headers.cookie);
        if(out.status!==200)return json(out.status,{error:'Too many active sessions.'});
        res.setHeader('Set-Cookie','snap_session='+out.id+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+out.maxAge);
        return json(200,{authenticated:true,user});
      }
      if(req.method==='POST'&&path==='/api/v1/login'){
        const body=await publicBody(req,2048),out=await access.loginWithSession(body.code,req.headers.cookie);
        if(out.status!==200)return json(out.status,{error:out.status===429?'Too many attempts or sessions. Try later.':'Invalid access code.'});
        res.setHeader('Set-Cookie','snap_session='+out.id+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+out.maxAge);
        return json(200,{authenticated:true});
      }
      const session=await access.validate(req.headers.cookie);
      if(req.method==='GET'&&path==='/api/v1/session')return json(200,{authenticated:!!session,user:session?.value.user||null});
      if(!session)return json(401,{error:'Sign in with your local access code.'});
      const user=session.value.user,bodyOf=authenticatedBody(req,session,access,bodies.read,accounts.ready);
      return await principal.run(user?.id,()=>dispatch({req,res,path,json,bodyOf,user,session,accounts,access,settings,env,fetchImpl,rankFetchImpl,now,work,writes,providerHealth:guard.snapshot}));
    }catch(e){if(!res.headersSent&&!res.destroyed)json(e instanceof RequestError||e instanceof AccountError||e instanceof LocalVisionError||e instanceof ProviderError||e instanceof ExtractionError?e.status:e instanceof InputError?400:502,{error:e instanceof RequestError||e instanceof AccountError||e instanceof LocalVisionError||e instanceof ProviderError||e instanceof ExtractionError||e instanceof InputError?e.message:'Analysis unavailable. Try again.'});}
  });
  server.maxConnections=128;
  server.on('close',()=>accounts.close());
  return server;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT||8002);
  const passcode=process.env.SNAP_ACCESS_CODE||randomBytes(24).toString('hex');
  const server=createServer({passcode,dataDir:process.env.SNAP_DATA_DIR||resolve('.snap-ai')});
  server.listen(port,'127.0.0.1',()=>{console.log('Snap AI local pilot: http://127.0.0.1:'+port);if(!process.env.SNAP_ACCESS_CODE)console.log('Local access code (keep private): '+passcode);});
  let stopping=false;
  for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{if(stopping)return;stopping=true;server.close(()=>process.exit(0));setTimeout(()=>process.exit(1),35000).unref();});
}
