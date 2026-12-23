import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {mkdtemp,rm,readFile} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {pool,migrate} from '../db.mjs';import {accountRepository} from '../account-repository.mjs';import {createStore} from '../../ai-service/src/accounts.mjs';import {readSQLite} from '../../ai-service/src/sqlite-store.mjs';import {openPartitioned,readPartitioned} from '../../ai-service/src/partitioned-store.mjs';
test('encrypted SQLite to normalized PostgreSQL snapshot and back, exact data reconciliation and stale revision rejection',async t=>{
 const db=pool(),id=randomUUID(),key='ab'.repeat(32),sqliteKey='cd'.repeat(32),dir=await mkdtemp(join(tmpdir(),'snap-pg-migrate-'));
 t.after(async()=>{await db.query('DELETE FROM account_snapshots WHERE id=$1',[id]);await db.end();await rm(dir,{recursive:true,force:true});});
 await migrate(db);
 const source=join(dir,'source'),restore=join(dir,'restore');const store=createStore({dir:source,storage:'sqlite',key:sqliteKey});
 const user=store.register('alice','test-password-123456'),conversation=store.createConversation(user.id,'Private migration title');store.append(user.id,conversation.id,'private question','private answer');store.library.add(user.id,{title:'CN',text:'TCP reliability'});store.issueInvite('bobby');store.createRecovery(user.id);store.close();
 const original=await readFile(join(source,'accounts.sqlite')),state=readSQLite(source,sqliteKey);
 const repo=accountRepository(db,{id,key});assert.deepEqual((await repo.initialize(state)).state,state);
 assert.deepEqual(await readFile(join(source,'accounts.sqlite')),original);
 await assert.rejects(accountRepository(db,{id,key:sqliteKey}).load(),/authentication failed/);
 await assert.rejects(repo.initialize(state));
 const rows=(await db.query('SELECT domain,payload FROM account_snapshot_records WHERE snapshot_id=$1',[id])).rows;assert.ok(rows.some(r=>r.domain==='conversations'));assert.ok(rows.every(r=>!r.payload.includes('private question')&&!r.payload.includes('TCP reliability')));
 const next=structuredClone(state);next.users[0].conversations[0].title='Changed';
 // Exercise every record partition, including empty collections and unknown extension fields.
 Object.assign(next.users[0],{cards:[{id:'synthetic-card',front:'question',back:'answer'}],progress:[{id:'synthetic-goal'}],social:{name:'Private profile'},assistant:{notes:[{id:'n',text:'private note'}],tasks:[{id:'t',done:false}],receipts:[],extra:'preserve'},wellness:{activityGoal:30,days:[{date:'2026-12-23',activityMinutes:15}]},futureField:{v:1}});assert.equal((await repo.commit(0,next)).revision,1);await assert.rejects(repo.commit(0,state),/Stale/);
 const latest=await repo.load();openPartitioned(restore,{key:sqliteKey,initialState:latest.state}).close();assert.deepEqual(readPartitioned(restore,sqliteKey),next);
 const restored=createStore({dir:restore,storage:'sqlite-partitioned',key:sqliteKey});assert.equal(restored.authenticate('alice','test-password-123456').id,user.id);restored.close();
 await db.query("DELETE FROM account_snapshot_records WHERE snapshot_id=$1 AND domain='conversations'",[id]);await assert.rejects(repo.load(),/integrity/);
});
