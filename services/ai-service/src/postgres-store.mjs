import {Worker,MessageChannel,receiveMessageOnPort} from 'node:worker_threads';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
// Compatibility boundary for synchronous legacy domain rules. This blocks the
// HTTP event loop during durable writes; use only in the bounded single-writer pilot.
export function openPostgres(dir,env){
 if(!env.DATABASE_URL||!uuid.test(env.SNAP_POSTGRES_SNAPSHOT_ID||'')||! /^[a-f0-9]{64}$/i.test(env.SNAP_POSTGRES_DATA_KEY||''))throw Error('PostgreSQL requires DATABASE_URL, snapshot UUID and dedicated encryption key.');
 if(dir&&['accounts.json','accounts.sqlite','accounts-v2.sqlite'].some(f=>existsSync(join(dir,f))))throw Error('Use an empty local directory for PostgreSQL serving; preserve the stopped SQLite source separately.');
 const {port1,port2}=new MessageChannel(),flag=new Int32Array(new SharedArrayBuffer(4));
 const worker=new Worker(new URL('../../platform-runtime/postgres-worker.mjs',import.meta.url),{workerData:{port:port2,flag,id:env.SNAP_POSTGRES_SNAPSHOT_ID,key:env.SNAP_POSTGRES_DATA_KEY,url:env.DATABASE_URL},transferList:[port2]});
 worker.on('error',()=>{});let closed=false,fault=false,revision,commits=0;
 function stop(){if(closed)return;closed=true;port1.close();void worker.terminate();}
 function call(action,state){
  if(closed||fault)throw Error('PostgreSQL repository unavailable; restart after verifying persisted state.');
  Atomics.store(flag,0,0);port1.postMessage({action,state,revision});
  if(Atomics.wait(flag,0,0,15000)==='timed-out'){fault=true;stop();throw Error('PostgreSQL transaction outcome uncertain; verify before restart.');}
  const result=receiveMessageOnPort(port1)?.message;
  if(!result?.ok){fault=true;stop();throw Error('PostgreSQL repository operation failed; verify snapshot, key and exclusive writer.');}
  return result.value;
 }
 try{const loaded=call('open');revision=loaded.revision;return {state:loaded.state,commit(next){const result=call('commit',next);revision=result.revision;commits++;},ready(){if(fault||closed)return false;try{return call('ready')===true;}catch{return false;}},stats(){return {format:'postgres-encrypted-pilot',commits,available:!fault&&!closed};},close(){if(!closed)try{call('close');}finally{stop();}}};}catch(e){stop();throw e;}
}
