import test from 'node:test';import assert from 'node:assert/strict';import {launchSettings} from '../src/launch-settings.mjs';import {createAccess} from '../src/access.mjs';import {createStore} from '../src/accounts.mjs';import {mkdtemp,rm,readFile} from 'node:fs/promises';import {join} from 'node:path';import {tmpdir} from 'node:os';import {execFileSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
test('closed beta fails closed without encrypted storage, explicit access code and disabled risky features',()=>{
 assert.throws(()=>launchSettings({SNAP_RELEASE_MODE:'public'}),/Unsupported/);
 assert.throws(()=>launchSettings({SNAP_RELEASE_MODE:'closed-beta'}),/encrypted SQLite/);
 const env={SNAP_RELEASE_MODE:'closed-beta',SNAP_STORAGE:'sqlite',SNAP_DATA_KEY:'ab'.repeat(32),SNAP_ACCESS_CODE:'a'.repeat(40),SNAP_DISABLE_COMMUNITY:'1',SNAP_DISABLE_WELLNESS:'1',SNAP_HOURLY_LIMIT:'20',SNAP_ACCOUNT_HOURLY_LIMIT:'5'};
 assert.deepEqual(launchSettings(env),{mode:'closed-beta',hourlyLimit:20,accountHourlyLimit:5});
 assert.throws(()=>launchSettings({...env,SNAP_DISABLE_COMMUNITY:'0'}),/requires community/);
 assert.throws(()=>launchSettings({...env,SNAP_ACCOUNT_HOURLY_LIMIT:'21'}),/must not exceed/);
});
test('rolling quotas are scoped to account and bounded globally',()=>{
 let now=0;const a=createAccess({passcode:'test-access-code-123456789',now:()=>now,hourlyLimit:3,accountHourlyLimit:2});
 assert.equal(a.charge('alice'),true);assert.equal(a.charge('alice'),true);assert.equal(a.charge('alice'),false);assert.equal(a.charge('bob'),true);assert.equal(a.charge('carol'),false);now+=3600001;assert.equal(a.charge('alice'),true);
});
test('offline migration, encrypted backup and separate restore preserve data and credentials',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'snap-restore-'));t.after(()=>rm(dir,{recursive:true,force:true}));const source=join(dir,'source'),backup=join(dir,'backup'),restore=join(dir,'restore'),password='restore-password-123456',key='ab'.repeat(32),newKey='cd'.repeat(32);
 const initial=createStore({dir:source}),u=initial.register('alice',password);initial.library.add(u.id,{title:'Private source',text:'private restoration marker'});
 const script=fileURLToPath(new URL('../tool/migrate-encrypted.mjs',import.meta.url));
 const execute=(from,to,sourceKey,targetKey)=>execFileSync(process.execPath,[script,from,to],{env:{...process.env,SNAP_SOURCE_DATA_KEY:sourceKey,SNAP_DATA_KEY:targetKey},stdio:'pipe'});
 execute(source,backup,'',key);assert.ok(!(await readFile(join(backup,'accounts.sqlite'))).includes(Buffer.from('private restoration marker')));
 execute(backup,restore,key,newKey);const db=createStore({dir:restore,storage:'sqlite',key:newKey});
 try{assert.equal(db.authenticate('alice',password).id,u.id);assert.equal(db.library.list(u.id)[0].title,'Private source');assert.equal(db.library.exportAll(u.id).documents[0].text,'private restoration marker');}finally{db.close();}
 assert.throws(()=>execute(source,restore,'',newKey));assert.ok((await readFile(join(source,'accounts.json'),'utf8')).includes('private restoration marker'));
});
