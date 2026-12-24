import {randomBytes} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,renameSync,unlinkSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {openSQLite,SQLITE_FILE,validateState} from './sqlite-store.mjs';
import {openPostgres} from './postgres-store.mjs';
import {openPartitioned,PARTITION_FILE} from './partitioned-store.mjs';
export const storageFile=storage=>({json:'accounts.json',sqlite:SQLITE_FILE,'sqlite-partitioned':PARTITION_FILE})[storage];
export function openRepository({dir,storage='json',key,env=process.env}={}){
 if(storage==='postgres')return openPostgres(dir,env);
 if(!['json','sqlite','sqlite-partitioned'].includes(storage))throw Error('Unsupported SNAP_STORAGE.');
 if(key&&storage==='json')throw Error('SNAP_DATA_KEY requires SQLite storage.');
 if(dir&&storage!=='sqlite-partitioned'&&existsSync(join(dir,PARTITION_FILE)))throw Error('Partitioned SQLite store exists; select sqlite-partitioned or migrate offline.');
 if(storage==='sqlite-partitioned')return openPartitioned(dir,{key});
 if(storage==='sqlite'){
  const db=openSQLite(dir,{key});
  return {...db,stats:()=>({format:'sqlite'})};
 }
 if(dir&&existsSync(join(dir,SQLITE_FILE)))throw Error('SQLite store exists; use SNAP_STORAGE=sqlite to prevent stale JSON writes.');
 const path=dir?join(dir,'accounts.json'):null;
 let state={version:1,users:[]};
 if(path){
  mkdirSync(dir,{recursive:true,mode:0o700});
  try{state=JSON.parse(readFileSync(path,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
  validateState(state);
 }
 return {state,commit(next){
  if(!path)return;
  const tmp=path+'.'+randomBytes(16).toString('hex')+'.tmp';
  try{writeFileSync(tmp,JSON.stringify(next),{mode:0o600,flag:'wx'});renameSync(tmp,path);}
  catch(e){try{unlinkSync(tmp);}catch{}throw e;}
 },ready:()=>true,close:()=>{},stats:()=>({format:path?'json':'memory'})};
}
