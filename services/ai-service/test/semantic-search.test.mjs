import test from 'node:test';import assert from 'node:assert/strict';
import {createStore} from '../src/accounts.mjs';
import {semanticSearch,semanticPreviewValid} from '../src/semantic-search.mjs';
test('hybrid search uses exact private excerpts, explicit consent and transient vectors',async()=>{
 const db=createStore(),a=db.register('alice','test-password-123456'),b=db.register('bobby','test-password-123456');
 const doc=db.library.add(a.id,{title:'Network',text:'Reliable transport protocol'});db.library.add(b.id,{title:'Other',text:'private other account'});
 const env={OPENAI_API_KEY:'mock',SNAP_PLATFORM_RANK_TOKEN:'a'.repeat(40)},body={query:'Delivery guarantees',documentId:doc.id,embeddingConsent:true};let calls=0;
 const v=Array(1536).fill(0);v[0]=1;
 const fetchImpl=async(url,opts)=>{calls++;assert.equal(url,'https://api.openai.com/v1/embeddings');assert.deepEqual(JSON.parse(opts.body).input,[body.query,'Reliable transport protocol']);return {ok:true,json:async()=>({data:[{index:0,embedding:v},{index:1,embedding:v}]})};};
 const rankFetch=async(url,opts)=>{assert.equal(url,'http://127.0.0.1:8010/operator/rank');assert.ok(!opts.body.includes('Reliable transport'));return {ok:true,json:async()=>({indices:[0]})};};
 await assert.rejects(semanticSearch(db.library,a.id,{...body,embeddingConsent:false},{env,fetchImpl,rankFetch}),e=>e.status===400);assert.equal(calls,0);
 await assert.rejects(semanticSearch(db.library,b.id,body,{env,fetchImpl,rankFetch}),e=>e.status===404);assert.equal(calls,0);
 const preview=await semanticSearch(db.library,a.id,body,{env,fetchImpl,rankFetch});assert.equal(preview.results[0].text,'Reliable transport protocol');assert.equal(semanticPreviewValid(db.library,a.id,preview),true);
 db.library.remove(a.id,doc.id);assert.equal(semanticPreviewValid(db.library,a.id,preview),false);
});
