import test from 'node:test';import assert from 'node:assert/strict';import {createServer} from '../server.mjs';
test('account usage is owner-scoped and an exhausted configured threshold blocks later provider calls',async t=>{
 let calls=0;const env={OPENAI_API_KEY:'mock',SNAP_CHAT_MODEL:'mock',SNAP_ACCOUNT_BUDGET_MICRO_USD:'1000',SNAP_MODEL_PRICES_JSON:JSON.stringify([{provider:'openai',model:'mock',inputMicroUsdPerMillion:1000000,outputMicroUsdPerMillion:1000000}])},passcode='budget-test-access-code-123456789',password='test-password-123456';
 const s=createServer({env,passcode,fetchImpl:async()=>{calls++;return {ok:true,json:async()=>({output:[{type:'message',content:[{type:'output_text',text:'Mock reply'}]}],usage:{input_tokens:1000,output_tokens:100}})};}});
 await new Promise(r=>s.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>s.close(r)));const base='http://127.0.0.1:'+s.address().port+'/api/v1/';
 const post=(path,body,cookie='')=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(body)}),get=(path,cookie)=>fetch(base+path,{headers:{cookie}}),cookie=r=>r.headers.get('set-cookie').split(';')[0];
 const guest=cookie(await post('login',{code:passcode}));
 for(const username of ['alice','bobby'])assert.equal((await post('account/register',{username,password},guest)).status,201);
 const a=cookie(await post('account/login',{username:'alice',password})),b=cookie(await post('account/login',{username:'bobby',password}));
 const conv=await (await post('conversations',{title:'Test'},a)).json();
 const path='conversations/'+conv.id+'/message';
 assert.equal((await post(path,{message:'Hello',consent:true},a)).status,200);
 assert.equal((await post(path,{message:'Again',consent:true},a)).status,429);assert.equal(calls,1);
 assert.equal((await (await get('account/usage',a)).json()).providers.openai.estimatedMicroUsd,1100);
 assert.equal((await (await get('account/usage',b)).json()).providers.openai.estimatedMicroUsd,0);
 assert.equal((await get('account/usage',guest)).status,403);
});
