import test from 'node:test';import assert from 'node:assert/strict';import {embeddings} from '../embeddings.mjs';
test('embedding generation requires consent and fixed model, restores ordering',async()=>{
 let calls=0;const env={SNAP_EMBEDDING_OPENAI_KEY:'test'},v=Array(1536).fill(.1);
 const fetchImpl=async(url,opts)=>{calls++;assert.equal(url,'https://api.openai.com/v1/embeddings');assert.equal(JSON.parse(opts.body).model,'text-embedding-3-small');return {ok:true,json:async()=>({data:[{index:1,embedding:v},{index:0,embedding:v}]})};};
 await assert.rejects(embeddings(env,['one'],false,fetchImpl),/consent/);assert.equal(calls,0);
 assert.equal((await embeddings(env,['one','two'],true,fetchImpl)).embeddings.length,2);assert.equal(calls,1);
});
