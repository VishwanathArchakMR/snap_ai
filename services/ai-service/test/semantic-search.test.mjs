import test from 'node:test';import assert from 'node:assert/strict';
import {createStore} from '../src/accounts.mjs';
import {semanticSearch,semanticPreviewValid} from '../src/semantic-search.mjs';
test('hybrid search uses exact private excerpts, explicit consent and transient vectors',async()=>{
 const db=createStore(),a=db.register('alice','test-password-123456'),b=db.register('bobby','test-password-123456');
 const doc=db.library.add(a.id,{title:'Network',text:'Reliable transport protocol'});db.library.add(b.id,{title:'Other',text:'private other account'});
 const env={OPENAI_API_KEY:'mock',SNAP_PLATFORM_RANK_TOKEN:'a'.repeat(40)},body={query:'Delivery guarantees',documentId:doc.id,embeddingConsent:true};let calls=0;
 const v=Array(1536).fill(0);v[0]=1;
 const fetchImpl=async(url,opts)=>{calls++;assert.equal(url,'https://api.openai.com/v1/embeddings');assert.deepEqual(JSON.parse(opts.body).input,[body.query,'Reliable transport protocol']);return {ok:true,json:async()=>({data:[{index:0,embedding:v},{index:1,embedding:v}]})};};
 const rankFetch=async(url,opts)=>{assert.equal(url,'http://127.0.0.1:8010/internal/rank');assert.ok(!opts.body.includes('Reliable transport'));return {ok:true,json:async()=>({indices:[0]})};};
 await assert.rejects(semanticSearch(db.library,a.id,{...body,embeddingConsent:false},{env,fetchImpl,rankFetch}),e=>e.status===400);assert.equal(calls,0);
 await assert.rejects(semanticSearch(db.library,b.id,body,{env,fetchImpl,rankFetch}),e=>e.status===404);assert.equal(calls,0);
 const preview=await semanticSearch(db.library,a.id,body,{env,fetchImpl,rankFetch});assert.equal(preview.results[0].text,'Reliable transport protocol');assert.equal(semanticPreviewValid(db.library,a.id,preview),true);
 db.library.remove(a.id,doc.id);assert.equal(semanticPreviewValid(db.library,a.id,preview),false);
});

import {createServer} from '../server.mjs';
test('hybrid HTTP preview supports flashcards and rejects deleted sources without repeat embeddings',async t=>{
 const vector=Array(1536).fill(0);vector[0]=1;let calls=0;
 const s=createServer({passcode:'semantic-test-access-code-123456789',env:{OPENAI_API_KEY:'mock',SNAP_PLATFORM_RANK_TOKEN:'x'.repeat(40)},fetchImpl:async()=>{calls++;return {ok:true,json:async()=>({object:'list',data:[{object:'embedding',index:0,embedding:vector},{object:'embedding',index:1,embedding:vector}],usage:{prompt_tokens:12}})};},rankFetchImpl:async()=>({ok:true,json:async()=>({indices:[0]})})});
 await new Promise(r=>s.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>s.close(r)));
 const base='http://127.0.0.1:'+s.address().port+'/api/v1/',post=(path,body,cookie='')=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(body)}),cookie=r=>r.headers.get('set-cookie').split(';')[0];
 const guest=cookie(await post('login',{code:'semantic-test-access-code-123456789'}));await post('account/register',{username:'alice',password:'test-password-123456'},guest);const u=cookie(await post('account/login',{username:'alice',password:'test-password-123456'})),v=cookie(await post('account/login',{username:'alice',password:'test-password-123456'}));
 const doc=await (await post('library/add',{title:'CN',text:'Reliable transport protocol',save:true},u)).json();
 const body={query:'delivery guarantees',documentId:doc.id,mode:'hybrid',embeddingConsent:true};
 const res=await post('library/search',body,u);assert.equal(res.status,200);const preview=await res.json();assert.equal(preview.results[0].text,'Reliable transport protocol');
 assert.equal((await post('learning/from-source',{previewId:preview.previewId,ref:'S1',deck:'CN',front:'What?',save:true},u)).status,201);
 await post('library/delete',{id:doc.id},v);
 assert.equal((await post('learning/from-source',{previewId:preview.previewId,ref:'S1',deck:'CN',front:'Again?',save:true},u)).status,409);assert.equal(calls,1);
});
