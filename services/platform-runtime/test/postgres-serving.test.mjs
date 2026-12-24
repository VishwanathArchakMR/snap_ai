import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {pool,migrate} from '../db.mjs';import {accountRepository} from '../account-repository.mjs';import {createServer} from '../../ai-service/server.mjs';import {createStore} from '../../ai-service/src/accounts.mjs';
test('existing HTTP application serves encrypted PostgreSQL snapshot, persists writes and rejects a second writer',async t=>{
 const db=pool(),id=randomUUID(),key='a1'.repeat(32);await migrate(db);
 const repo=accountRepository(db,{id,key});await repo.initialize({version:1,users:[]});
 const env={SNAP_STORAGE:'postgres',DATABASE_URL:process.env.DATABASE_URL,SNAP_POSTGRES_SNAPSHOT_ID:id,SNAP_POSTGRES_DATA_KEY:key},passcode='postgres-test-code-123456789',password='test-password-123456';let s;
 async function stop(){if(s){const old=s;s=null;await new Promise(r=>old.close(r));}}
 t.after(async()=>{await stop();await db.query('DELETE FROM account_snapshots WHERE id=$1',[id]);await db.end();});
 async function start(){s=createServer({env,passcode});await new Promise(r=>s.listen(0,'127.0.0.1',r));}
 const base=()=> 'http://127.0.0.1:'+s.address().port;
 const post=(path,body,cookie='')=>fetch(base()+'/api/v1/'+path,{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(body)});
 const cookie=r=>{assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0];};
 await start();assert.throws(()=>createStore({storage:'postgres',env}),/PostgreSQL repository/);
 const guest=cookie(await post('login',{code:passcode}));assert.equal((await post('account/register',{username:'alice',password},guest)).status,201);
 let u=cookie(await post('account/login',{username:'alice',password}));const doc=await (await post('library/add',{title:'Database',text:'Private persisted record',save:true},u)).json();assert.ok(doc.id);
 assert.equal((await repo.load()).state.users[0].documents[0].text,'Private persisted record');
 await stop();await start();u=cookie(await post('account/login',{username:'alice',password}));
 const list=await (await fetch(base()+'/api/v1/library/list',{headers:{cookie:u}})).json();assert.equal(list.documents[0].id,doc.id);
 assert.equal((await post('account/delete',{password},u)).status,200);assert.equal((await repo.load()).state.users.length,0);
});
