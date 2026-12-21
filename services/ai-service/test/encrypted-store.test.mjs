import test from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,rm,readFile} from 'node:fs/promises';import {join} from 'node:path';import {tmpdir} from 'node:os';import {createStore} from '../src/accounts.mjs';import {openSQLite} from '../src/sqlite-store.mjs';import {stateCodec} from '../src/state-codec.mjs';
const key='ab'.repeat(32),password='test-password-123456';
test('authenticated encrypted storage persists and fails closed with missing or wrong key',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'snap-encrypted-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 let db=createStore({dir,storage:'sqlite',key});const u=db.register('alice',password);db.wellness.change(u.id,'save',{date:db.wellness.snapshot(u.id).today,activityMinutes:null,sleepMinutes:null,mealNote:'unique private marker',revision:0,save:true});db.close();
 assert.ok(!(await readFile(join(dir,'accounts.sqlite'))).includes(Buffer.from('unique private marker')));
 assert.throws(()=>createStore({dir,storage:'sqlite'}),/requires SNAP_DATA_KEY/);
 assert.throws(()=>createStore({dir,storage:'sqlite',key:'cd'.repeat(32)}),/authentication failed/);
 db=createStore({dir,storage:'sqlite',key});try{assert.equal(db.wellness.snapshot(u.id).days[0].mealNote,'unique private marker');}finally{db.close();}
});
test('plaintext cannot be silently relabeled encrypted; tampering fails authentication',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'snap-plain-'));t.after(()=>rm(dir,{recursive:true,force:true}));const db=openSQLite(dir);db.close();assert.throws(()=>openSQLite(dir,{key}),/offline migration/);assert.throws(()=>createStore({key}),/requires SQLite/);
 const c=stateCodec(key),encoded=c.encode({version:1,users:[]});const bytes=Buffer.from(encoded.split(':')[1],'base64');bytes[bytes.length-1]^=1;assert.throws(()=>c.decode('snap-encrypted-v1:'+bytes.toString('base64')),/authentication failed/);
});
