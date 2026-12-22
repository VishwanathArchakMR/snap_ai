import test from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,rm,readFile} from 'node:fs/promises';import {join} from 'node:path';import {tmpdir} from 'node:os';import {DatabaseSync} from 'node:sqlite';
import {openPartitioned,readPartitioned,PARTITION_FILE} from '../src/partitioned-store.mjs';
const key='ab'.repeat(32),alice='a'.repeat(32),bob='b'.repeat(32);
const initial={version:1,users:[{id:alice,private:'secret Alice'},{id:bob,private:'secret Bob'}],invites:[]};
test('partition writes only changed account rows; stale writes rollback atomically',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'snap-partition-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const db=openPartitioned(dir,{key,initialState:initial}),stale=openPartitioned(dir,{key});
 const raw=new DatabaseSync(join(dir,PARTITION_FILE),{readOnly:true});
 const payload=id=>raw.prepare('SELECT payload FROM snap_accounts WHERE account_id=?').get(id).payload;
 try{
  const unchanged=payload(bob),old=payload(alice);
  db.commit({...initial,users:[{id:alice,private:'changed'},initial.users[1]]});
  assert.notEqual(payload(alice),old);assert.equal(payload(bob),unchanged);
  assert.deepEqual(db.stats(),{format:'partitioned-sqlite',commits:1,accountRowsWritten:1,accountRowsDeleted:0});
  assert.equal(stale.ready(),false);assert.throws(()=>stale.commit({...initial,users:[]}),/Concurrent/);
  assert.equal(payload(bob),unchanged);assert.equal(readPartitioned(dir,key).users.length,2);
  db.commit({version:1,users:[initial.users[1]],invites:[]});assert.equal(db.stats().accountRowsDeleted,1);
  assert.deepEqual(readPartitioned(dir,key).users,[initial.users[1]]);
 }finally{raw.close();stale.close();db.close();}
 assert.ok(!(await readFile(join(dir,PARTITION_FILE))).includes(Buffer.from('secret Bob')));
 assert.throws(()=>openPartitioned(dir,{key:'cd'.repeat(32)}),/authentication failed/);
});
test('manifest detects ciphertext swaps, row replacement, and missing rows',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'snap-integrity-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 openPartitioned(dir,{key,initialState:initial}).close();
 const raw=new DatabaseSync(join(dir,PARTITION_FILE));
 try{
  const saved=raw.prepare('SELECT payload FROM snap_accounts WHERE account_id=?').get(alice).payload;
  const other=raw.prepare('SELECT payload FROM snap_accounts WHERE account_id=?').get(bob).payload;
  raw.prepare('UPDATE snap_accounts SET payload=? WHERE account_id=?').run(other,alice);
  assert.throws(()=>readPartitioned(dir,key),/integrity/);
  raw.prepare('UPDATE snap_accounts SET payload=? WHERE account_id=?').run(saved,alice);
  raw.prepare('DELETE FROM snap_accounts WHERE account_id=?').run(bob);
  assert.throws(()=>readPartitioned(dir,key),/integrity/);
 }finally{raw.close();}
});
