import test from 'node:test';import assert from 'node:assert/strict';import {connectSessions} from '../sessions.mjs';import {pilotAuth} from '../pilot-auth.mjs';
test('Redis pilot session registry atomically limits, replaces and revokes hashed tokens',async t=>{
 const redis=await connectSessions();t.after(()=>redis.quit());const run=pilotAuth(redis),a={id:'a'.repeat(32),username:'alice',epoch:'1'.repeat(64)},b={id:'b'.repeat(32),username:'bobby',epoch:'2'.repeat(64)};
 const sessions=[];try{
  for(let i=0;i<10;i++){const x=await run({action:'issue',user:i===9?b:a});assert.equal(x.status,200);sessions.push(x.id);}
  assert.equal((await run({action:'issue',user:a})).status,429);
  const replaced=await run({action:'issue',user:a,previous:sessions[0]});sessions.push(replaced.id);assert.equal(replaced.status,200);assert.equal((await run({action:'read',id:sessions[0]})).session,null);
  assert.deepEqual((await run({action:'read',id:replaced.id})).session.user,a);
  await run({action:'revoke-user',userId:a.id});assert.equal((await run({action:'read',id:replaced.id})).session,null);assert.deepEqual((await run({action:'read',id:sessions[9]})).session.user,b);
 }finally{for(const id of sessions)await run({action:'revoke',id});}
});
