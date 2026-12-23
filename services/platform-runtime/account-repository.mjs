import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {stateCodec} from '../ai-service/src/state-codec.mjs';
import {transaction} from './db.mjs';
import {uuid} from './jobs.mjs';
const domains={conversations:['conversations'],documents:['documents'],cards:['cards'],progress:['progress'],notes:['assistant','notes'],tasks:['assistant','tasks'],receipts:['assistant','receipts'],wellnessDays:['wellness','days']};
const hash=text=>createHash('sha256').update(text).digest('hex');
const codec=(key,id,...path)=>stateCodec(key,['SNAP.AI PostgreSQL migration v1',id,...path].join(':'));
function check(id,key){if(!uuid(id)||typeof key!=='string'||!/^[0-9a-f]{64}$/i.test(key))throw Error('Valid snapshot UUID and encryption key required.');}
function location(base,path){return path.length===1?base:base[path[0]];}
function encode(id,key,state,revision){
 if(state?.version!==1||!Array.isArray(state.users))throw Error('Invalid source state.');
 const {users,...shared}=structuredClone(state),rows=[],records=[],seen=new Set();
 for(const [ordinal,user] of users.entries()){
  if(!/^[a-f0-9]{32}$/.test(user?.id||'')||seen.has(user.id))throw Error('Invalid or duplicate account identity.');
  seen.add(user.id);
  const shape={};
  for(const [domain,path] of Object.entries(domains)){
   const parent=location(user,path),field=path.at(-1),values=parent?.[field];
   if(!Array.isArray(values))continue;
   shape[domain]=values.length;delete parent[field];
   for(const [n,value] of values.entries())records.push({account_id:user.id,domain,ordinal:n,payload:codec(key,id,user.id,domain,n).encode(value)});
  }
  rows.push({account_id:user.id,ordinal,payload:codec(key,id,user.id,'base').encode({user,shape})});
 }
 const inventory={users:rows.map(({account_id,ordinal,payload})=>[account_id,ordinal,hash(payload)]),records:records.map(({account_id,domain,ordinal,payload})=>[account_id,domain,ordinal,hash(payload)])};
 return {rows,records,manifest:codec(key,id,'manifest').encode({revision,shared,inventory})};
}
const ordered=items=>items.map(x=>JSON.stringify(x)).sort();
async function read(c,id,key){
 const head=(await c.query('SELECT revision,manifest FROM account_snapshots WHERE id=$1',[id])).rows[0];if(!head)throw Error('Snapshot not found.');
 const revision=Number(head.revision),manifest=codec(key,id,'manifest').decode(head.manifest);
 if(!Number.isSafeInteger(revision)||manifest.revision!==revision||manifest.shared?.version!==1||Object.hasOwn(manifest.shared,'users'))throw Error('Invalid snapshot manifest.');
 const rows=(await c.query('SELECT account_id,ordinal,payload FROM account_snapshot_users WHERE snapshot_id=$1 ORDER BY ordinal',[id])).rows;
 const records=(await c.query('SELECT account_id,domain,ordinal,payload FROM account_snapshot_records WHERE snapshot_id=$1 ORDER BY ordinal',[id])).rows;
 const inventory={users:rows.map(({account_id,ordinal,payload})=>[account_id,ordinal,hash(payload)]),records:records.map(({account_id,domain,ordinal,payload})=>[account_id,domain,ordinal,hash(payload)])};
 for(const group of ['users','records'])if(!isDeepStrictEqual(ordered(inventory[group]),ordered(manifest.inventory[group])))throw Error('Snapshot integrity mismatch.');
 const users=rows.map((row,i)=>{
  const {user,shape}=codec(key,id,row.account_id,'base').decode(row.payload);
  if(user.id!==row.account_id||row.ordinal!==i)throw Error('Account identity mismatch.');
  for(const [domain,count] of Object.entries(shape)){
   const path=domains[domain],parent=path&&location(user,path);
   if(!parent||!Number.isInteger(count)||count<0||Object.hasOwn(parent,path.at(-1)))throw Error('Invalid record shape.');
   const group=records.filter(x=>x.account_id===row.account_id&&x.domain===domain);
   if(group.length!==count||group.some((x,i)=>x.ordinal!==i))throw Error('Missing account records.');
   parent[path.at(-1)]=group.map(x=>codec(key,id,x.account_id,x.domain,x.ordinal).decode(x.payload));
  }
  return user;
 });
 return {revision,state:{...manifest.shared,users}};
}
async function writeRows(c,id,data){
 for(const row of data.rows)await c.query('INSERT INTO account_snapshot_users(snapshot_id,account_id,ordinal,payload) VALUES($1,$2,$3,$4)',[id,row.account_id,row.ordinal,row.payload]);
 for(const row of data.records)await c.query('INSERT INTO account_snapshot_records(snapshot_id,account_id,domain,ordinal,payload) VALUES($1,$2,$3,$4,$5)',[id,row.account_id,row.domain,row.ordinal,row.payload]);
}
export function accountRepository(db,{id,key}){
 check(id,key);
 return {
 async initialize(state){
  const data=encode(id,key,state,0);
  return transaction(db,async c=>{
   await c.query('INSERT INTO account_snapshots(id,revision,manifest) VALUES($1,0,$2)',[id,data.manifest]);await writeRows(c,id,data);
   const loaded=await read(c,id,key);if(!isDeepStrictEqual(loaded.state,state))throw Error('Migration reconciliation failed.');return loaded;
  });
 },
 async load(){return transaction(db,async c=>{await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');return read(c,id,key);});},
 async commit(expected,state){
  if(!Number.isSafeInteger(expected)||expected<0||expected>=Number.MAX_SAFE_INTEGER)throw Error('Invalid expected revision.');
  const data=encode(id,key,state,expected+1);
  return transaction(db,async c=>{
   const current=await c.query('SELECT revision FROM account_snapshots WHERE id=$1 FOR UPDATE',[id]);if(Number(current.rows[0]?.revision)!==expected)throw Error('Stale snapshot revision.');
   await read(c,id,key); // authenticate the old snapshot before replacing it
   await c.query('DELETE FROM account_snapshot_users WHERE snapshot_id=$1',[id]);
   await writeRows(c,id,data);
   await c.query('UPDATE account_snapshots SET revision=$2,manifest=$3 WHERE id=$1',[id,expected+1,data.manifest]);
   const loaded=await read(c,id,key);if(!isDeepStrictEqual(loaded.state,state))throw Error('Snapshot reconciliation failed.');return loaded;
  });
 }
 };
}
