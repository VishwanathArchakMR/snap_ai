import assert from 'node:assert/strict';
import {createServer} from '../../services/ai-service/server.mjs';
const token=process.env.SNAP_PLATFORM_RANK_TOKEN;
assert.ok(token&&token.length>=32);
const embedding=Array(1536).fill(0);embedding[0]=1;
let providerCalls=0;
const server=createServer({passcode:'synthetic-integration-access-code-123456789',env:{OPENAI_API_KEY:'synthetic-no-network',SNAP_PLATFORM_RANK_TOKEN:token},fetchImpl:async(url,opts)=>{
 assert.equal(url,'https://api.openai.com/v1/embeddings');providerCalls++;
 const input=JSON.parse(opts.body).input;
 return {ok:true,json:async()=>({object:'list',data:input.map((_,index)=>({object:'embedding',index,embedding})),usage:{prompt_tokens:20}})};
}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{
 const base='http://127.0.0.1:'+server.address().port+'/api/v1/';
 const post=(path,body,cookie='')=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(body)});
 const cookie=r=>r.headers.get('set-cookie').split(';')[0];
 const guest=cookie(await post('login',{code:'synthetic-integration-access-code-123456789'}));
 assert.equal((await post('account/register',{username:'alice',password:'synthetic-password-123456'},guest)).status,201);
 const u=cookie(await post('account/login',{username:'alice',password:'synthetic-password-123456'}));
 const doc=await (await post('library/add',{title:'Networking',text:'Reliable transport protocol',save:true},u)).json();
 const body={query:'Delivery guarantees',documentId:doc.id,mode:'hybrid'};
 assert.equal((await post('library/search',{...body,embeddingConsent:false},u)).status,400);assert.equal(providerCalls,0);
 const response=await post('library/search',{...body,embeddingConsent:true},u);
 assert.equal(response.status,200,await response.clone().text());
 const preview=await response.json();assert.equal(preview.results[0].text,'Reliable transport protocol');assert.equal(providerCalls,1);
 assert.equal((await post('learning/from-source',{previewId:preview.previewId,ref:'S1',deck:'Networking',front:'What is the subject?',save:true},u)).status,201);
 const metrics=await (await fetch('http://127.0.0.1:'+server.address().port+'/metrics')).json();
 assert.equal(metrics.monthlyProviderUsage.providers.openai.inputTokens,20);
 console.log('Existing library -> private runtime -> PostgreSQL vector ranking -> source-linked flashcard verified with synthetic embeddings.');
}finally{await new Promise(r=>server.close(r));}
