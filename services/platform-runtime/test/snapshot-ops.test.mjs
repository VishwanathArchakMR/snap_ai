import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {mkdtemp,rm,readFile} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {pool,migrate} from '../db.mjs';import {accountRepository} from '../account-repository.mjs';import {backupSnapshot,operatorSummary} from '../snapshot-ops.mjs';import {readPartitioned} from '../../ai-service/src/partitioned-store.mjs';
test('consistent PostgreSQL backup reopens exactly, refuses overwrite, and status does not disclose identities',async t=>{
 const db=pool(),id=randomUUID(),dir=await mkdtemp(join(tmpdir(),'snap-backup-')),key='ab'.repeat(32),backupKey='cd'.repeat(32);await migrate(db);
 t.after(async()=>{await db.query('DELETE FROM account_snapshots WHERE id=$1',[id]);await db.end();await rm(dir,{recursive:true,force:true});});
 const repo=accountRepository(db,{id,key}),state={version:1,users:[{id:'a'.repeat(32),username:'private-user-marker',conversations:[{id:'test',title:'private-title-marker'}],documents:[],cards:[],assistant:{tasks:[]}}]};
 await repo.initialize(state);
 const target=join(dir,'backup'),receipt=await backupSnapshot(repo,target,backupKey);
 assert.equal(receipt.revision,0);assert.deepEqual(readPartitioned(target,backupKey),state);assert.equal(JSON.parse(await readFile(join(target,'verified.json'),'utf8')).sha256,receipt.sha256);
 await assert.rejects(backupSnapshot(repo,target,backupKey));assert.throws(()=>readPartitioned(target,key));
 const summary=await operatorSummary(repo);assert.equal(summary.accounts,1);assert.equal(summary.conversations,1);assert.ok(!JSON.stringify(summary).includes('private-user-marker'));
 assert.deepEqual((await repo.load()).state,state);
});
