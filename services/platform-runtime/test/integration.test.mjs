import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {pool,migrate} from '../db.mjs';import {enqueue,claim,finish,cancel,search,rankTransient} from '../jobs.mjs';import {connectSessions,sessions} from '../sessions.mjs';
test('PostgreSQL queue claims are exclusive, transactional, tenant-scoped, cancellable; Redis revocation',async t=>{
 const db=pool();const redis=await connectSessions();t.after(async()=>{await redis.quit();await db.end();});await migrate(db);
 const a=randomUUID(),b=randomUUID();await db.query('INSERT INTO workspaces(id) VALUES($1),($2)',[a,b]);
 const embedding=Array(1536).fill(0);embedding[0]=1;
 const body={id:randomUUID(),title:'Networking',chunks:[{text:'Reliable transport protocol',embedding}]};
 const queued=await enqueue(db,a,'request-key-123456789',body);assert.equal((await enqueue(db,a,'request-key-123456789',body)).id,queued.id);
 await assert.rejects(enqueue(db,a,'request-key-123456789',{...body,title:'different'}),/conflict/);
 const pair=await Promise.all([claim(db),claim(db)]);const job=pair.find(Boolean);assert.equal(pair.filter(Boolean).length,1);assert.equal(job.id,queued.id);
 assert.equal(await finish(db,job),true);assert.equal(await finish(db,job),false);
 assert.equal((await search(db,a,'unrelated words',embedding))[0].body,'Reliable transport protocol');assert.equal((await search(db,b,'transport',embedding)).length,0);
 const next=await enqueue(db,a,'request-key-987654321',{...body,id:randomUUID()});assert.equal(await cancel(db,b,next.id),false);assert.equal(await cancel(db,a,next.id),true);assert.equal(await claim(db),null);
 const recoverable=await enqueue(db,a,'request-key-recovery-12345',{...body,id:randomUUID()});const stale=await claim(db);assert.equal(stale.id,recoverable.id);await db.query("UPDATE jobs SET lease_until=now()-interval '1 second' WHERE id=$1",[stale.id]);const recovered=await claim(db);assert.equal(recovered.id,stale.id);assert.notEqual(recovered.lease,stale.lease);assert.equal(await finish(db,stale),false);assert.equal(await finish(db,recovered),true);
 const s=sessions(redis),token=await s.issue(a),second=await s.issue(a),other=await s.issue(b);assert.deepEqual(await s.read(token),{workspace:a});await s.revoke(token);assert.equal(await s.read(token),null);await s.revokeWorkspace(a);assert.equal(await s.read(second),null);assert.deepEqual(await s.read(other),{workspace:b});
 await db.query('DELETE FROM workspaces WHERE id=ANY($1::uuid[])',[[a,b]]);
});

test('transient vector ranking combines lexical rank with cosine similarity without storing any rows',async t=>{
 const db=pool();t.after(()=>db.end());await migrate(db);
 const x=Array(1536).fill(0),y=[...x],z=[...x];x[0]=1;y[1]=1;z[0]=1;z[1]=1;
 const before=(await db.query('SELECT count(*)::int n FROM chunks')).rows[0].n;
 assert.deepEqual((await rankTransient(db,{query:x,vectors:[y,x,z],lexicalRanks:[1,null,2]})).indices,[2,0,1]);
 assert.equal((await db.query('SELECT count(*)::int n FROM chunks')).rows[0].n,before);
});
