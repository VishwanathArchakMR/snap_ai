import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,openSync,closeSync,chmodSync} from 'node:fs';
import {join} from 'node:path';
import {stateCodec} from './state-codec.mjs';
import {SQLITE_FILE,validateState} from './sqlite-store.mjs';
const require=createRequire(import.meta.url);
export const PARTITION_FILE='accounts-v2.sqlite';
const manifestCodec=key=>stateCodec(key,'SNAP.AI partitioned manifest v2');
const userCodec=(key,id)=>stateCodec(key,'SNAP.AI account partition v2:'+id);
const digest=payload=>createHash('sha256').update(payload,'utf8').digest('hex');
const validId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
function split(state){
 validateState(state);
 const {users,...shared}=state;
 const records=new Map();
 for(const user of users){
  if(!validId(user?.id)||records.has(user.id))throw Error('Invalid or duplicate account partition ID.');
  records.set(user.id,JSON.stringify(user));
 }
 return {shared,records};
}
function requireKey(key){
 if(!key)throw Error('Partitioned SQLite requires SNAP_DATA_KEY.');
 manifestCodec(key);
}
function readState(db,key){
 const row=db.prepare('SELECT revision,payload FROM snap_manifest WHERE id=1').get();
 if(!row||!Number.isSafeInteger(row.revision)||row.revision<0)throw Error('Missing or invalid partition manifest.');
 const manifest=manifestCodec(key).decode(row.payload);
 if(manifest?.format!==2||manifest.revision!==row.revision||!Array.isArray(manifest.accounts)||!manifest.shared||Object.hasOwn(manifest.shared,'users'))throw Error('Invalid partition manifest.');
 const rows=new Map(db.prepare('SELECT account_id,payload FROM snap_accounts').all().map(x=>[x.account_id,x.payload]));
 const users=[],records=new Map(),hashes=new Map();
 for(const entry of manifest.accounts){
  const id=entry?.id,payload=rows.get(id);
  if(!validId(id)||!payload||records.has(id)||entry.digest!==digest(payload))throw Error('Account partition integrity check failed.');
  const user=userCodec(key,id).decode(payload);
  if(user?.id!==id)throw Error('Account partition identity mismatch.');
  users.push(user);records.set(id,JSON.stringify(user));hashes.set(id,entry.digest);
 }
 if(rows.size!==users.length)throw Error('Unexpected account partitions.');
 const state=validateState({...manifest.shared,users});
 return {state,revision:row.revision,records,hashes};
}
// A read-only snapshot for migration/verification. Stop the source writer first.
export function readPartitioned(dir,key){
 requireKey(key);
 const path=join(dir,PARTITION_FILE);
 if(!existsSync(path))throw Error('Partitioned source does not exist.');
 const {DatabaseSync}=require('node:sqlite'),db=new DatabaseSync(path,{readOnly:true});
 try{return readState(db,key).state;}finally{db.close();}
}
export function openPartitioned(dir,{key,initialState}={}){
 requireKey(key);
 if(!dir)throw Error('Partitioned SQLite requires a persistent directory.');
 mkdirSync(dir,{recursive:true,mode:0o700});
 const path=join(dir,PARTITION_FILE);
 if(existsSync(join(dir,SQLITE_FILE))||existsSync(join(dir,'accounts.json')))throw Error('Legacy store found. Migrate offline into a new partitioned directory.');
 if(initialState!==undefined&&existsSync(path))throw Error('Import destination already exists.');
 const {DatabaseSync}=require('node:sqlite');
 const existed=existsSync(path);
 closeSync(openSync(path,'a',0o600));chmodSync(path,0o600);
 const db=new DatabaseSync(path);
 try{
  db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL;');
  if(!existed){
   const {shared,records}=split(initialState??{version:1,users:[]});
   db.exec('BEGIN IMMEDIATE');
   try{
    db.exec('CREATE TABLE snap_manifest (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, payload TEXT NOT NULL); CREATE TABLE snap_accounts (account_id TEXT PRIMARY KEY, payload TEXT NOT NULL) WITHOUT ROWID;');
    const insert=db.prepare('INSERT INTO snap_accounts(account_id,payload) VALUES(?,?)'),accounts=[];
    for(const [id,json] of records){const payload=userCodec(key,id).encode(JSON.parse(json));insert.run(id,payload);accounts.push({id,digest:digest(payload)});}
    db.prepare('INSERT INTO snap_manifest(id,revision,payload) VALUES(1,0,?)').run(manifestCodec(key).encode({format:2,revision:0,shared,accounts}));
    db.exec('COMMIT');
   }catch(e){db.exec('ROLLBACK');throw e;}
  }
  let {state,revision,records,hashes}=readState(db,key);
  const upsert=db.prepare('INSERT INTO snap_accounts(account_id,payload) VALUES(?,?) ON CONFLICT(account_id) DO UPDATE SET payload=excluded.payload');
  const remove=db.prepare('DELETE FROM snap_accounts WHERE account_id=?');
  const update=db.prepare('UPDATE snap_manifest SET revision=revision+1,payload=? WHERE id=1 AND revision=?');
  let writes=0,deletes=0,commits=0;
  return {state,commit(next){
   const {shared,records:nextRecords}=split(next);
   const nextHashes=new Map(),changed=[];
   for(const [id,json] of nextRecords){
    if(records.get(id)===json){nextHashes.set(id,hashes.get(id));continue;}
    const payload=userCodec(key,id).encode(JSON.parse(json));changed.push([id,payload]);nextHashes.set(id,digest(payload));
   }
   const removed=[...records.keys()].filter(id=>!nextRecords.has(id));
   const payload=manifestCodec(key).encode({format:2,revision:revision+1,shared,accounts:[...nextHashes].map(([id,digest])=>({id,digest}))});
   db.exec('BEGIN IMMEDIATE');
   try{
    if(update.run(payload,revision).changes!==1)throw Error('Concurrent account store modification; restart the single writer.');
    for(const [id,value] of changed)upsert.run(id,value);
    for(const id of removed)remove.run(id);
    db.exec('COMMIT');
   }catch(e){db.exec('ROLLBACK');throw e;}
   revision++;records=nextRecords;hashes=nextHashes;commits++;writes+=changed.length;deletes+=removed.length;
  },ready(){try{return db.prepare('SELECT revision FROM snap_manifest WHERE id=1').get()?.revision===revision;}catch{return false;}},
  stats(){return {format:'partitioned-sqlite',commits,accountRowsWritten:writes,accountRowsDeleted:deletes};},
  close(){db.close();}};
 }catch(e){db.close();throw e;}
}
