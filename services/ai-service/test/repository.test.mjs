import test from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createStore} from '../src/accounts.mjs';import {createServer} from '../server.mjs';
const key='ab'.repeat(32),password='test-password-123456';
test('partitioned repository preserves full domain behavior and prevents accidental fallback',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'snap-repo-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 let db=createStore({dir,storage:'sqlite-partitioned',key});const u=db.register('alice',password),v=db.register('bobby',password);
 const before=db.storageStats();const d=db.library.add(u.id,{title:'CN',text:'TCP reliable delivery'});
 db.learning.add(u.id,{deck:'CN',front:'TCP?',back:'Reliable delivery'},{documentId:d.id});
 assert.equal(db.storageStats().accountRowsWritten-before.accountRowsWritten,2);
 assert.equal(db.library.list(v.id).length,0);db.close();
 assert.throws(()=>createStore({dir}),/Partitioned SQLite/);
 assert.throws(()=>createStore({dir,storage:'sqlite',key}),/Partitioned SQLite/);
 db=createStore({dir,storage:'sqlite-partitioned',key});try{assert.equal(db.authenticate('alice',password).id,u.id);assert.equal(db.learning.list(u.id).length,1);db.library.remove(u.id,d.id);assert.equal(db.learning.list(u.id).length,0);}finally{db.close();}
});
test('closed beta accepts encrypted partitioned storage and reports anonymous storage metrics',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'snap-repo-http-'));const code='private-beta-test-access-code-123456789';
 const server=createServer({dataDir:dir,env:{SNAP_STORAGE:'sqlite-partitioned',SNAP_DATA_KEY:key,SNAP_ACCESS_CODE:code,SNAP_RELEASE_MODE:'closed-beta',SNAP_DISABLE_WELLNESS:'1',SNAP_DISABLE_COMMUNITY:'1'}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(async()=>{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});});
 const base='http://127.0.0.1:'+server.address().port;assert.equal((await fetch(base+'/ready')).status,200);const m=await (await fetch(base+'/metrics')).json();assert.equal(m.storage.format,'partitioned-sqlite');assert.equal(m.storage.accountRowsWritten,0);assert.ok(!JSON.stringify(m).includes(key));
});
