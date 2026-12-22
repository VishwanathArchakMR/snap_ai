import {createRequire} from 'node:module';
import {existsSync,readFileSync,openSync,closeSync,chmodSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {stateCodec} from './state-codec.mjs';
const require=createRequire(import.meta.url);
export const SQLITE_FILE='accounts.sqlite';
export function validateState(value){
 if(value?.version!==1||!Array.isArray(value.users))throw Error('Unsupported local account store.');
 return value;
}
// Read-only migration source; do not initialize or modify an existing store.
export function readSQLite(dir,key){
 const path=join(dir,SQLITE_FILE);
 if(!existsSync(path))throw Error('SQLite source does not exist.');
 const {DatabaseSync}=require('node:sqlite'),db=new DatabaseSync(path,{readOnly:true});
 try{
  const row=db.prepare('SELECT payload FROM snap_state WHERE id=1').get();
  if(!row)throw Error('Missing SQLite state.');
  return validateState(stateCodec(key).decode(row.payload));
 }finally{db.close();}
}
export function openSQLite(dir,{key,initialState}={}){
 const codec=stateCodec(key);
 if(!dir)throw Error('SQLite requires a persistent data directory.');
 mkdirSync(dir,{recursive:true,mode:0o700});
 const path=join(dir,SQLITE_FILE),legacy=join(dir,'accounts.json');
 if(existsSync(join(dir,'accounts-v2.sqlite')))throw Error('Partitioned SQLite store exists; migrate offline.');
 // Node >=22.13 is required for the bundled SQLite module.
 if(codec.encrypted&&existsSync(legacy))throw Error('Legacy JSON found. Migrate offline into a separate encrypted directory.');
 if(initialState!==undefined&&existsSync(path))throw Error('Import destination already exists.');
 const {DatabaseSync}=require('node:sqlite');
 closeSync(openSync(path,'a',0o600));chmodSync(path,0o600);
 const db=new DatabaseSync(path);
 try{
  db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL;');
  db.exec('CREATE TABLE IF NOT EXISTS snap_state (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, payload TEXT NOT NULL)');
  let row=db.prepare('SELECT revision,payload FROM snap_state WHERE id=1').get();
  if(!row){
   const initial=initialState!==undefined?validateState(initialState):existsSync(legacy)?validateState(JSON.parse(readFileSync(legacy,'utf8'))):{version:1,users:[]};
   const payload=codec.encode(initial);
   db.prepare('INSERT INTO snap_state(id,revision,payload) VALUES(1,0,?)').run(payload);
   row={revision:0,payload};
  }
  let revision=row.revision;
  const state=validateState(codec.decode(row.payload));
  const update=db.prepare('UPDATE snap_state SET payload=?,revision=revision+1 WHERE id=1 AND revision=?');
  return {state,commit(next){
   if(update.run(codec.encode(next),revision).changes!==1)throw Error('Concurrent account store modification; restart the single writer.');
   revision++;
  },ready(){try{return db.prepare('SELECT revision FROM snap_state WHERE id=1').get()?.revision===revision;}catch{return false;}},
  close(){db.close();}};
 }catch(e){db.close();throw e;}
}
