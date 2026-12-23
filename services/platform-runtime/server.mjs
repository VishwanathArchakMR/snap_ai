import http from 'node:http';
import {randomUUID,createHash,timingSafeEqual} from 'node:crypto';
import {pool} from './db.mjs';
import {connectSessions,sessions} from './sessions.mjs';
import {enqueue,cancel,search,uuid,rankTransient} from './jobs.mjs';
import {billingConfig,checkout,verifyEvent,applyEvent} from './billing.mjs';
import {embeddings} from './embeddings.mjs';
import {pilotAuth} from './pilot-auth.mjs';
const env=process.env,operator=env.SNAP_PLATFORM_OPERATOR_TOKEN,rankToken=env.SNAP_PLATFORM_RANK_TOKEN,authToken=env.SNAP_SHARED_AUTH_TOKEN;
if(authToken&&(authToken.length<32||authToken===operator||authToken===rankToken))throw Error('Use a distinct private authentication credential.');
if(rankToken&&(rankToken.length<32||rankToken===operator))throw Error('Use a distinct private rank token of at least 32 characters.');
if(!operator||operator.length<32)throw Error('SNAP_PLATFORM_OPERATOR_TOKEN of at least 32 characters required.');
const billing=billingConfig(env),db=pool(),redis=await connectSessions(env),session=sessions(redis);
const authenticatePilot=pilotAuth(redis);
const hash=v=>createHash('sha256').update(v).digest();
const privileged=token=>typeof token==='string'&&timingSafeEqual(hash(token),hash(operator));
let requests=0,errors=0,bodyReaders=0;
async function raw(req,max){
 if(bodyReaders>=4)throw Error('Request capacity reached.');
 bodyReaders++;
 try{let n=0,parts=[];for await(const b of req){n+=b.length;if(n>max)throw Error('Body too large.');parts.push(b);}return Buffer.concat(parts);}finally{bodyReaders--;}
}
const jsonBody=async(req,max=2*1024*1024)=>{if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw Error('JSON required.');const b=JSON.parse((await raw(req,max)).toString('utf8'));if(!b||typeof b!=='object'||Array.isArray(b))throw Error('Object required.');return b;};
const server=http.createServer({requestTimeout:15000,headersTimeout:5000,maxHeaderSize:8192},async(req,res)=>{
 requests++;
 const send=(status,body)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(body));};
 const path=req.url;
 try{
  if(req.method==='GET'&&path==='/ready'){await db.query('SELECT 1');await redis.ping();return send(200,{ready:true});}
  if(req.method==='GET'&&path==='/metrics'){
   const rows=(await db.query('SELECT status,count(*)::int AS n FROM jobs GROUP BY status')).rows;
   res.writeHead(200,{'Content-Type':'text/plain; version=0.0.4','Cache-Control':'no-store'});
   return res.end('snap_platform_requests_total '+requests+'\nsnap_platform_errors_total '+errors+'\n'+rows.map(x=>'snap_platform_jobs{status="'+x.status+'"} '+x.n).join('\n')+'\n');
  }
  if(req.method==='POST'&&path==='/billing/test/webhook'){
   if(!billing)return send(503,{error:'Test billing disabled.'});
   const event=verifyEvent(await raw(req,256000),req.headers['stripe-signature'],billing.secret);
   return send(200,await applyEvent(db,billing,event));
  }
  const token=typeof req.headers.authorization==='string'&&req.headers.authorization.startsWith('Bearer ')?req.headers.authorization.slice(7):null;
  if(path==='/internal/pilot-auth'){
   if(req.method!=='POST')return send(404,{error:'Not found.'});
   if(!authToken||typeof token!=='string'||!timingSafeEqual(hash(token),hash(authToken)))return send(401,{error:'Authentication service credential required.'});
   const result=await authenticatePilot(await jsonBody(req,4096));return send(result.status===429?429:200,result);
  }
  if(path==='/internal/rank'){
   if(req.method!=='POST')return send(404,{error:'Not found.'});
   if(!rankToken||typeof token!=='string'||!timingSafeEqual(hash(token),hash(rankToken)))return send(401,{error:'Ranking credential required.'});
   return send(200,await rankTransient(db,await jsonBody(req,1024*1024)));
  }
  if(privileged(token)){
   if(req.method!=='POST')return send(404,{error:'Not found.'});
   if(path==='/operator/workspaces'){const id=randomUUID();await db.query('INSERT INTO workspaces(id) VALUES($1)',[id]);return send(201,{id});}
   const b=await jsonBody(req,4096);
   if(!uuid(b.workspace)||!(await db.query('SELECT 1 FROM workspaces WHERE id=$1',[b.workspace])).rowCount)return send(404,{error:'Workspace not found.'});
   if(path==='/operator/sessions')return send(201,{token:await session.issue(b.workspace)});
   if(path==='/operator/revoke'){await session.revokeWorkspace(b.workspace);return send(200,{revoked:true});}
   if(path==='/operator/delete'){await session.revokeWorkspace(b.workspace);await db.query('DELETE FROM workspaces WHERE id=$1',[b.workspace]);return send(200,{deleted:true});}
   return send(404,{error:'Not found.'});
  }
  const auth=await session.read(token);if(!auth)return send(401,{error:'Authentication required.'});
  const workspace=auth.workspace;
  if(!(await db.query('SELECT 1 FROM workspaces WHERE id=$1',[workspace])).rowCount)return send(401,{error:'Workspace unavailable.'});
  const bucket='snap:rate:'+workspace;
  const rate=await redis.eval("local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],60) end; return n",{keys:[bucket],arguments:[]});
  if(rate>60)return send(429,{error:'Request limit reached.'});
  if(req.method==='GET'&&path==='/jobs'){return send(200,{jobs:(await db.query('SELECT id,status,kind,attempts,created_at,finished_at FROM jobs WHERE workspace_id=$1 ORDER BY created_at DESC LIMIT 100',[workspace])).rows});}
  if(req.method==='GET'&&path==='/billing/test/status'){return send(200,{testMode:true,subscription:(await db.query('SELECT status,price_id FROM subscriptions WHERE workspace_id=$1',[workspace])).rows[0]??null});}
  if(req.method!=='POST')return send(404,{error:'Not found.'});
  const b=await jsonBody(req);
  // Recheck the session after asynchronous body reads before doing any write.
  if(!(await session.read(token)))return send(401,{error:'Session revoked.'});
  if(path==='/jobs/index')return send(202,await enqueue(db,workspace,b.requestKey,b.document));
  if(path==='/jobs/cancel'&&uuid(b.id))return send(200,{cancelled:await cancel(db,workspace,b.id)});
  if(path==='/embeddings')return send(200,await embeddings(env,b.texts,b.consent));
  if(path==='/search')return send(200,{results:await search(db,workspace,b.query,b.embedding)});
  if(path==='/logout'){await session.revoke(token);return send(200,{signedOut:true});}
  if(path==='/billing/test/checkout'){if(!billing)return send(503,{error:'Test billing disabled.'});return send(200,await checkout(billing,workspace,b.requestKey));}
  return send(404,{error:'Not found.'});
 }catch{errors++;if(!res.headersSent&&!res.destroyed)send(400,{error:'Request could not be completed.'});}
});
server.maxConnections=64;
server.listen(Number(env.PORT||8010),env.SNAP_PLATFORM_BIND||'127.0.0.1');
for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>server.close(async()=>{await redis.quit();await db.end();process.exit(0);}));
