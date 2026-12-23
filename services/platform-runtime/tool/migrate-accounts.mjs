// Offline migration only. Never print state, credentials or plaintext exports.
import {existsSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {pool,migrate} from '../db.mjs';
import {accountRepository} from '../account-repository.mjs';
import {readSQLite,openSQLite,SQLITE_FILE} from '../../ai-service/src/sqlite-store.mjs';
import {readPartitioned,openPartitioned,PARTITION_FILE} from '../../ai-service/src/partitioned-store.mjs';
const [action,id,dir]=process.argv.slice(2),key=process.env.SNAP_POSTGRES_DATA_KEY,sqliteKey=process.env.SNAP_DATA_KEY;
if(!['import','restore','verify'].includes(action)||!id||!dir||!sqliteKey)throw Error('Usage: migrate-accounts.mjs import|verify|restore SNAPSHOT_UUID SQLITE_DIRECTORY (protected keys in environment)');
const db=pool();
try{
 await migrate(db);const repo=accountRepository(db,{id,key});
 if(action==='restore'){
  if(existsSync(dir))throw Error('Restore destination must be new.');
  const {state}=await repo.load();mkdirSync(dir,{mode:0o700});
  openPartitioned(dir,{key:sqliteKey,initialState:state}).close();
  if(!isDeepStrictEqual(readPartitioned(dir,sqliteKey),state))throw Error('Restore reconciliation failed.');
 }else{
  const legacy=existsSync(join(dir,SQLITE_FILE)),partitioned=existsSync(join(dir,PARTITION_FILE));
  if(legacy===partitioned)throw Error('Select exactly one stopped encrypted SQLite source.');
  const state=partitioned?readPartitioned(dir,sqliteKey):readSQLite(dir,sqliteKey);
  if(action==='import')await repo.initialize(state);
  if(!isDeepStrictEqual((await repo.load()).state,state))throw Error('Source reconciliation failed.');
 }
 console.log('Encrypted account snapshot reconciliation passed.');
}finally{await db.end();}
