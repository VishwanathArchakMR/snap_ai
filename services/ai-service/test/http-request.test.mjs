import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {authenticatedBody,readJson,createBodyBudget} from '../src/http/request.mjs';
function input(chunks){const req=Readable.from(chunks.map(x=>Buffer.from(x)));req.headers={'content-type':'application/json',cookie:'snap_session=original'};return req;}
test('authenticated body revalidates original session identity',async()=>{
 const session={id:'original'};
 for(const current of [null,{id:'different'}])await assert.rejects(authenticatedBody(input(['{"a":1}']),session,{session:()=>current})(100),e=>e.status===401);
 assert.deepEqual(await authenticatedBody(input(['{"a":1}']),session,{session:()=>session})(100),{a:1});
});
test('body reader rejects oversized, malformed and non-object data',async()=>{
 for(const [data,limit,status] of [['{"a":123}',3,413],['[1]',100,400],['{',100,400]])await assert.rejects(readJson(input([data]),limit),e=>e.status===status);
});

test('body reservations are bounded and released even on failed reads',async()=>{
 const pending=[];const b=createBodyBudget({capacity:10,read:async()=>new Promise((resolve,reject)=>pending.push({resolve,reject}))});
 const one=b.read({},6);assert.equal(b.snapshot().reservedBytes,6);
 await assert.rejects(b.read({},5),e=>e.status===429);
 const two=b.read({},4);assert.equal(b.snapshot().reservedBytes,10);
 pending[0].resolve({ok:true});assert.deepEqual(await one,{ok:true});
 pending[1].reject(Error('disconnect'));await assert.rejects(two,/disconnect/);
 assert.deepEqual(b.snapshot(),{capacityBytes:10,reservedBytes:0,rejected:1});
});
test('readiness is rechecked after body read',async()=>{
 await assert.rejects(authenticatedBody(input(['{}']),{id:'original'},{session:()=>({id:'original'})},readJson,()=>false)(100),e=>e.status===503);
});
