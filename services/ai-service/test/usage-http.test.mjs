import test from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,rm} from 'node:fs/promises';import {join} from 'node:path';import {tmpdir} from 'node:os';import {createStore} from '../src/accounts.mjs';import {createServer} from '../server.mjs';
const key='ab'.repeat(32),passcode='durable-work-test-code-123456789',password='test-password-123456';
test('HTTP admission survives restart, exposes only owner metadata and never retries interrupted work',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'snap-http-ledger-'));let server;let time=1000,calls=0;
 const stop=async()=>{if(server){const current=server;server=null;await new Promise(r=>current.close(r));}};
 t.after(async()=>{await stop();await rm(dir,{recursive:true,force:true});});
 const seed=createStore({dir,storage:'sqlite-partitioned',key,now:()=>time});
 const alice=seed.register('alice',password),bob=seed.register('bobby',password);
 seed.executionLedger.admit(alice.id,'vision',{globalLimit:4,accountLimit:2});seed.close();
 const env={SNAP_STORAGE:'sqlite-partitioned',SNAP_DATA_KEY:key,SNAP_HOURLY_LIMIT:'4',SNAP_ACCOUNT_HOURLY_LIMIT:'2',OPENAI_API_KEY:'mock',SNAP_CHAT_MODEL:'mock'};
 async function start(){server=createServer({dataDir:dir,env,passcode,now:()=>time,fetchImpl:async()=>{calls++;return {ok:true,json:async()=>({output:[{type:'message',content:[{type:'output_text',text:'Mock answer'}]}]})};}});await new Promise(r=>server.listen(0,'127.0.0.1',r));}
 const base=()=> 'http://127.0.0.1:'+server.address().port;
 const post=(path,body,cookie='')=>fetch(base()+'/api/v1/'+path,{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(body)});
 const get=(path,cookie='')=>fetch(base()+'/api/v1/'+path,{headers:{cookie}});
 const login=async name=>(await post('account/login',{username:name,password})).headers.get('set-cookie').split(';')[0];
 await start();assert.equal(calls,0);
 const a=await login('alice'),b=await login('bobby');const guest=(await post('login',{code:passcode})).headers.get('set-cookie').split(';')[0];
 assert.equal((await get('account/operations',guest)).status,403);assert.equal((await get('account/operations')).status,401);
 const first=await (await get('account/operations',a)).json();assert.equal(first.operations.length,1);assert.equal(first.operations[0].status,'interrupted');assert.equal((await (await get('account/operations',b)).json()).operations.length,0);
 const conv=await (await post('conversations',{title:'Test'},a)).json();
 assert.equal((await post('conversations/'+conv.id+'/message',{message:'private prompt marker',consent:true},a)).status,200);assert.equal(calls,1);
 const exported=await (await post('account/export',{password,confirm:true},a)).json();assert.equal(exported.recentOperations.length,2);assert.ok(!JSON.stringify(exported.recentOperations).includes('private prompt marker'));
 await stop();await start();const session=await login('alice');
 assert.equal((await post('conversations/'+conv.id+'/message',{message:'another prompt',consent:true},session)).status,429);assert.equal(calls,1);
 const operations=await (await get('account/operations',session)).json();assert.equal(operations.operations.length,2);assert.equal(operations.operations[0].status,'settled');assert.ok(!JSON.stringify(operations).includes('private prompt marker'));
 time+=3600000;assert.equal((await post('conversations/'+conv.id+'/message',{message:'new hour',consent:true},session)).status,200);assert.equal(calls,2);
 const metrics=await (await fetch(base()+'/metrics')).json();assert.equal(metrics.usageLedger.admitted,1);assert.ok(!JSON.stringify(metrics).includes(alice.id));assert.ok(!JSON.stringify(metrics).includes(bob.id));
});
