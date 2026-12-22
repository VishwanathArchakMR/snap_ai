import test from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createServer} from '../server.mjs';
test('chat request keys prevent repeat provider sends across restart and reject changed payloads',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'snap-chat-idempotency-'));let server,calls=0,fail=false;
 const env={SNAP_STORAGE:'sqlite-partitioned',SNAP_DATA_KEY:'ab'.repeat(32),OPENAI_API_KEY:'mock',SNAP_CHAT_MODEL:'mock'},passcode='idempotency-test-access-123456789',password='test-password-123456';
 const stop=async()=>{if(server){const s=server;server=null;await new Promise(r=>s.close(r));}};
 t.after(async()=>{await stop();await rm(dir,{recursive:true,force:true});});
 async function start(){server=createServer({dataDir:dir,env,passcode,fetchImpl:async()=>{calls++;if(fail)throw Error('network failure');return {ok:true,json:async()=>({output:[{type:'message',content:[{type:'output_text',text:'Mock answer'}]}]})};}});await new Promise(r=>server.listen(0,'127.0.0.1',r));}
 const post=(path,body,cookie='')=>fetch('http://127.0.0.1:'+server.address().port+'/api/v1/'+path,{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(body)});
 const cookie=r=>r.headers.get('set-cookie').split(';')[0];const login=async()=>cookie(await post('account/login',{username:'alice',password}));
 await start();const guest=cookie(await post('login',{code:passcode}));await post('account/register',{username:'alice',password},guest);let u=await login();
 const conv=await (await post('conversations',{title:'Test'},u)).json(),path='conversations/'+conv.id+'/message';
 const body={requestId:'request-1234567890123456',message:'hello',consent:true};
 assert.equal((await post(path,body,u)).status,200);assert.equal(calls,1);
 assert.equal((await post(path,body,u)).status,200);assert.equal(calls,1);
 assert.equal((await post(path,{...body,message:'changed'},u)).status,409);assert.equal(calls,1);
 fail=true;const second={...body,requestId:'request-9876543210987654'};
 assert.equal((await post(path,second,u)).status,502);assert.equal(calls,2);
 await stop();await start();u=await login();fail=false;
 const replay=await post(path,body,u);assert.equal(replay.status,200);assert.equal((await replay.json()).messages.length,2);
 assert.equal((await post(path,second,u)).status,409);assert.equal(calls,2);
 assert.equal((await post(path,{...body,requestId:'new-request-123456789'},u)).status,200);assert.equal(calls,3);
});
