import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {authenticatedBody,readJson} from '../src/http/request.mjs';
function input(chunks){const req=Readable.from(chunks.map(x=>Buffer.from(x)));req.headers={'content-type':'application/json',cookie:'snap_session=original'};return req;}
test('authenticated body revalidates original session identity',async()=>{
 const session={id:'original'};
 for(const current of [null,{id:'different'}])await assert.rejects(authenticatedBody(input(['{"a":1}']),session,{session:()=>current})(100),e=>e.status===401);
 assert.deepEqual(await authenticatedBody(input(['{"a":1}']),session,{session:()=>session})(100),{a:1});
});
test('body reader rejects oversized, malformed and non-object data',async()=>{
 for(const [data,limit,status] of [['{"a":123}',3,413],['[1]',100,400],['{',100,400]])await assert.rejects(readJson(input([data]),limit),e=>e.status===status);
});
