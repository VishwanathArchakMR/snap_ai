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

test('Redis write budget is shared across clients and scoped to account and domain',async t=>{
 const redis=await connectSessions();t.after(()=>redis.quit());const a=pilotAuth(redis),b=pilotAuth(redis),userId='c'.repeat(32),other='d'.repeat(32);
 const request={action:'write-limit',userId,group:'library'};
 try{
  const results=await Promise.all(Array.from({length:35},(_,i)=>(i%2?a:b)(request)));
  assert.equal(results.filter(r=>r.allowed).length,30);
  assert.equal((await b(request)).allowed,false);assert.equal((await a({...request,userId:other})).allowed,true);assert.equal((await a({...request,group:'learning'})).allowed,true);
  await assert.rejects(a({...request,group:'arbitrary'}));
 }finally{await redis.del(['snap:pilot-auth:v1:write:library:'+userId,'snap:pilot-auth:v1:write:library:'+other,'snap:pilot-auth:v1:write:learning:'+userId]);}
});
