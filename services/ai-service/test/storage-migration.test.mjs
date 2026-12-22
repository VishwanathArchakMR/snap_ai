import test from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,rm,readFile} from 'node:fs/promises';import {join} from 'node:path';import {tmpdir} from 'node:os';import {execFileSync} from 'node:child_process';import {fileURLToPath} from 'node:url';import {createStore} from '../src/accounts.mjs';import {readSQLite} from '../src/sqlite-store.mjs';import {readPartitioned,PARTITION_FILE} from '../src/partitioned-store.mjs';
const script=fileURLToPath(new URL('../tool/migrate-encrypted.mjs',import.meta.url)),key='ab'.repeat(32),nextKey='cd'.repeat(32),password='test-password-123456';
test('reversible offline migration preserves credentials, domain state, invitation and recovery hashes',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'snap-partition-migrate-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const source=join(dir,'source'),target=join(dir,'target'),restored=join(dir,'restored');
 const db=createStore({dir:source,storage:'sqlite',key});
 const a=db.register('alice',password),b=db.register('bobby',password),inv=db.issueInvite('carol'),recovery=db.createRecovery(a.id);
 db.social.update(a.id,{enabled:true,name:'Alice',bio:''});db.social.update(b.id,{enabled:true,name:'Bob',bio:''});db.social.perform(a.id,'message',{target:b.id,text:'private migration message'});
 const c=db.createConversation(a.id,'Original');db.append(a.id,c.id,'question','answer');db.library.add(a.id,{title:'CN',text:'TCP reliable delivery'});db.close();
 const expected=readSQLite(source,key),original=await readFile(join(source,'accounts.sqlite'));
 const run=(src,dest,fromKey,toKey,format)=>execFileSync(process.execPath,[script,src,dest],{env:{...process.env,SNAP_SOURCE_DATA_KEY:fromKey,SNAP_DATA_KEY:toKey,SNAP_TARGET_STORAGE:format},stdio:'pipe'});
 run(source,target,key,nextKey,'sqlite-partitioned');assert.deepEqual(await readFile(join(source,'accounts.sqlite')),original);
 assert.deepEqual(readPartitioned(target,nextKey),expected);assert.ok(!(await readFile(join(target,PARTITION_FILE))).includes(Buffer.from('private migration message')));
 const upgraded=createStore({dir:target,storage:'sqlite-partitioned',key:nextKey});try{
  assert.equal(upgraded.authenticate('alice',password).id,a.id);
  assert.equal(upgraded.social.snapshot(b.id).messages[0].text,'private migration message');
  assert.equal(upgraded.get(a.id,c.id).messages.length,2);
  assert.equal(upgraded.register('carol',password,{requireInvite:true,invite:inv.code}).username,'carol');
  assert.equal(upgraded.recover('alice',recovery.code,'new-password-123456').id,a.id);
 }finally{upgraded.close();}
 const latest=readPartitioned(target,nextKey);run(target,restored,nextKey,key,'sqlite');assert.deepEqual(readSQLite(restored,key),latest);
 assert.throws(()=>run(source,target,key,nextKey,'sqlite-partitioned'));
 assert.throws(()=>run(target,join(dir,'wrong-key'),key,nextKey,'sqlite'));
});
