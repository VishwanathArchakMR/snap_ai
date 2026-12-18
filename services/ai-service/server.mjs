import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {randomBytes} from 'node:crypto';
import {analyze,InputError,MAX_BYTES} from './src/analysis/vision.mjs';
import {createAccess} from './src/access.mjs';

const assets=new Map([['/',['index.html','text/html; charset=utf-8']],['/app.js',['app.js','text/javascript; charset=utf-8']],['/style.css',['style.css','text/css; charset=utf-8']]]);
const root=new URL('../../apps/snap-ai-web/mvp/',import.meta.url);
class RequestError extends Error {constructor(status,message){super(message);this.status=status;}}
async function readJson(req,limit){
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw new RequestError(415,'JSON required.');
  if(Number(req.headers['content-length'])>limit){req.resume();throw new RequestError(413,'Request too large.');}
  const chunks=[];let length=0;
  for await(const chunk of req){length+=chunk.length;if(length>limit)throw new RequestError(413,'Request too large.');chunks.push(chunk);}
  let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new RequestError(400,'Invalid JSON.');}
  if(!body||typeof body!=='object'||Array.isArray(body))throw new RequestError(400,'Invalid request.');
  return body;
}
export function createServer({env=process.env,fetchImpl=fetch,passcode=env.SNAP_ACCESS_CODE||randomBytes(24).toString('hex'),now=Date.now,hourlyLimit=30}={}) {
  const access=createAccess({passcode,now,hourlyLimit});
  let busy=false;
  return http.createServer({requestTimeout:40000,headersTimeout:10000},async(req,res)=>{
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
    if(req.method==='GET'&&path==='/health')return json(200,{status:'ok',visionConfigured:!!(env.OPENAI_API_KEY&&env.SNAP_VISION_MODEL)});
    if(req.method==='GET'&&assets.has(path)){
      try{const [file,type]=assets.get(path);const data=await readFile(new URL(file,root));res.writeHead(200,{'Content-Type':type});res.end(data);}catch{json(500,{error:'UI unavailable.'});}return;
    }
    try{
      if(req.method==='POST'&&path==='/api/v1/login'){
        const body=await readJson(req,2048),out=access.login(body.code);
        if(out.status!==200)return json(out.status,{error:out.status===429?'Too many attempts or sessions. Try later.':'Invalid access code.'});
        const old=access.session(req.headers.cookie);if(old)access.logout(old.id);
        res.setHeader('Set-Cookie','snap_session='+out.id+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+out.maxAge);
        return json(200,{authenticated:true});
      }
      const session=access.session(req.headers.cookie);
      if(req.method==='GET'&&path==='/api/v1/session')return json(200,{authenticated:!!session});
      if(!session)return json(401,{error:'Sign in with your local access code.'});
      if(req.method==='GET'&&path==='/api/v1/history')return json(200,{items:session.value.history});
      if(req.method==='POST'&&path==='/api/v1/logout'){
        await readJson(req,2048);access.logout(session.id);
        res.setHeader('Set-Cookie','snap_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
        return json(200,{authenticated:false});
      }
      if(req.method==='POST'&&path==='/api/v1/history/clear'){
        await readJson(req,2048);session.value.history=[];return json(200,{items:[]});
      }
      if(req.method!=='POST'||path!=='/api/v1/analyze')return json(404,{error:'Not found.'});
      if(busy)return json(429,{error:'An analysis is already running.'});
      if(!access.charge())return json(429,{error:'Hourly analysis limit reached.'});
      busy=true;
      try{
        const body=await readJson(req,Math.ceil(MAX_BYTES/3)*4+4096);
        const result=await analyze(body,{env,fetchImpl});
        if(body.remember===true&&access.session(req.headers.cookie))access.remember(session.value,result,body.question||'');
        return json(200,result);
      }finally{busy=false;}
    }catch(e){if(!res.headersSent&&!res.destroyed)json(e instanceof RequestError?e.status:e instanceof InputError?400:502,{error:e instanceof RequestError||e instanceof InputError?e.message:'Analysis unavailable. Try again.'});}
  });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT||8002);
  const passcode=process.env.SNAP_ACCESS_CODE||randomBytes(24).toString('hex');
  createServer({passcode}).listen(port,'127.0.0.1',()=>{console.log('Snap AI local pilot: http://127.0.0.1:'+port);if(!process.env.SNAP_ACCESS_CODE)console.log('Local access code (keep private): '+passcode);});
}
