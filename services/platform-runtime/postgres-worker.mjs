import {workerData} from 'node:worker_threads';
import pg from 'pg';
import {accountRepository} from './account-repository.mjs';
const {port,flag,id,key,url}=workerData;
let client,repo,failed=false,opened=false;
function respond(ok,value){port.postMessage({ok,value});Atomics.store(flag,0,1);Atomics.notify(flag,0);}
port.on('message',async({action,state,revision})=>{
 try{
  if(failed)throw Error('Connection lost.');
  if(action==='open'){
   if(opened)throw Error('Already open.');
   client=new pg.Client({connectionString:url,connectionTimeoutMillis:5000,statement_timeout:10000});
   client.on('error',()=>{failed=true;});
   await client.connect();
   const lock=(await client.query('SELECT pg_try_advisory_lock(hashtextextended($1::text,0)) AS acquired',[id])).rows[0].acquired;
   if(!lock)throw Error('Snapshot has another serving writer.');
   // Same dedicated connection holds advisory lock and executes every transaction.
   const db={connect:async()=>({query:(...args)=>client.query(...args),release(){}})};
   repo=accountRepository(db,{id,key});const loaded=await repo.load();opened=true;return respond(true,loaded);
  }
  if(!opened)throw Error('Repository not open.');
  if(action==='ready'){
   const row=(await client.query('SELECT revision FROM account_snapshots WHERE id=$1',[id])).rows[0];
   if(Number(row?.revision)!==revision)throw Error('Stale serving writer.');
   return respond(true,true);
  }
  if(action==='commit'){const result=await repo.commit(revision,state);return respond(true,{revision:result.revision});}
  if(action==='close'){await client.end();opened=false;return respond(true,true);}
  throw Error('Unknown operation.');
 }catch{failed=true;try{await client?.end();}catch{}respond(false,null);}
});
