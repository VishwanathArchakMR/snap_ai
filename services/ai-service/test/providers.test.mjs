import test from 'node:test';import assert from 'node:assert/strict';
import {createServer} from '../server.mjs';import {routeIntent} from '../src/hub.mjs';
import {reply} from '../src/chat.mjs';import {analyze} from '../src/analysis/vision.mjs';import {providerCapabilities} from '../src/providers.mjs';
const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2uoAAAAASUVORK5CYII=';
const env={OPENAI_API_KEY:'o',SNAP_CHAT_MODEL:'o-text',SNAP_VISION_MODEL:'o-image',GEMINI_API_KEY:'g',SNAP_GEMINI_CHAT_MODEL:'g-text',SNAP_GEMINI_VISION_MODEL:'g-image',ANTHROPIC_API_KEY:'c',SNAP_CLAUDE_CHAT_MODEL:'c-text',SNAP_CLAUDE_VISION_MODEL:'c-image'};
const responses={openai:{output:[{type:'message',content:[{type:'output_text',text:'answer'}]}]},gemini:{candidates:[{content:{parts:[{thought:true,text:'hidden'},{text:'answer'}]}}]},claude:{content:[{type:'thinking',thinking:'hidden'},{type:'text',text:'answer'}]}};
test('provider contracts use fixed destinations and selected credentials',async()=>{
 assert.ok(providerCapabilities(env).every(p=>p.chat&&p.vision));assert.ok(!JSON.stringify(providerCapabilities(env)).includes('g-text'));
 for(const provider of ['openai','gemini','claude']){
  let calls=0;const fetchImpl=async(url,opts)=>{calls++;const b=JSON.parse(opts.body);assert.equal(opts.redirect,'error');
   if(provider==='openai'){assert.equal(url,'https://api.openai.com/v1/responses');assert.equal(opts.headers.Authorization,'Bearer o');assert.equal(b.store,false);}
   if(provider==='gemini'){assert.match(url,/^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/g-(text|image):generateContent$/);assert.equal(opts.headers['x-goog-api-key'],'g');assert.ok(!url.includes('key='));}
   if(provider==='claude'){assert.equal(url,'https://api.anthropic.com/v1/messages');assert.equal(opts.headers['x-api-key'],'c');assert.match(b.model,/^c-(text|image)$/);}
   return {ok:true,json:async()=>responses[provider]};
  };
  assert.equal(await reply({message:'Hello',provider,consent:true,consentProvider:provider},{env,fetchImpl}),'answer');
  const v=await analyze({image,engine:'cloud',provider,consent:true,consentProvider:provider},{env,fetchImpl});assert.equal(v.provider,provider);assert.equal(v.answer,'answer');assert.equal(calls,2);
 }
});
test('consent mismatch, unknown or unavailable provider cannot transmit data',async()=>{
 const fetchImpl=()=>assert.fail('Unexpected network request');
 for(const body of [{provider:'gemini',consent:true},{provider:'claude',consent:true,consentProvider:'openai'},{provider:'evil',consent:true,consentProvider:'evil'}])await assert.rejects(reply({message:'Private',...body},{env,fetchImpl}),e=>e.status===400);
 await assert.rejects(reply({message:'Private',provider:'claude',consent:true,consentProvider:'claude'},{env:{},fetchImpl}),e=>e.status===503);
 assert.equal((await analyze({image,engine:'metadata',provider:'claude',consent:true},{env,fetchImpl})).mode,'metadata');
 let calls=0;await assert.rejects(reply({message:'Private',provider:'gemini',consent:true,consentProvider:'gemini'},{env,fetchImpl:async()=>{calls++;return {ok:false};}}),e=>e.status===502);assert.equal(calls,1);
});

test('routing suggests a configured provider without transmitting any data',()=>{
 const e={GEMINI_API_KEY:'g',SNAP_GEMINI_CHAT_MODEL:'g-text',SNAP_GEMINI_VISION_MODEL:'g-image'};
 const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
 assert.equal(routeIntent({goal:'Explain gravity'},e,fail).provider,'gemini');
 assert.equal(routeIntent({goal:'Describe my photo'},e,fail).provider,'gemini');
 assert.equal(routeIntent({goal:'Describe my photo'},{},fail).engine,'metadata');
});
test('HTTP provider consent, multimodal payload, and stored attribution',async t=>{
 const calls=[],code='provider-test-access-123456789',password='test-password-123456';
 const s=createServer({passcode:code,env,fetchImpl:async(url,opts)=>{
  const b=JSON.parse(opts.body);calls.push({url,b});
  if(url.includes('googleapis'))return {ok:true,json:async()=>responses.gemini};
  if(url.includes('anthropic'))return {ok:true,json:async()=>responses.claude};
  assert.fail('Unexpected fallback');
 }});
 await new Promise(r=>s.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>s.close(r)));
 const root='http://127.0.0.1:'+s.address().port,base=root+'/api/v1/';
 const post=(path,body,cookie='')=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(body)});
 const cookie=r=>r.headers.get('set-cookie').split(';')[0];
 const health=await (await fetch(root+'/health')).json();assert.equal(health.providers.length,3);assert.ok(health.providers.every(p=>p.chat&&p.vision));
 const guest=cookie(await post('login',{code}));
 await post('account/register',{username:'provideruser',password},guest);
 const u=cookie(await post('account/login',{username:'provideruser',password}));
 const c=await (await post('conversations',{title:'Provider test'},u)).json(),path='conversations/'+c.id+'/message';
 assert.equal((await post(path,{message:'Describe',image,provider:'gemini',consent:true,consentProvider:'claude'},u)).status,400);assert.equal(calls.length,0);
 const sent=await post(path,{message:'Describe',image,provider:'gemini',consent:true,consentProvider:'gemini'},u);assert.equal(sent.status,200);
 const d=await sent.json();assert.equal(d.messages[1].provider,'gemini');assert.ok(!JSON.stringify(d).includes('base64'));
 assert.deepEqual(calls[0].b.contents.at(-1).parts[1].inlineData,{mimeType:'image/png',data:image.split(',')[1]});
 const follow=await post(path,{message:'Follow up',provider:'claude',consent:true,consentProvider:'claude'},u);assert.equal(follow.status,200);assert.equal((await follow.json()).messages[3].provider,'claude');
 assert.ok(!JSON.stringify(calls[1]).includes(image.split(',')[1]));assert.equal(calls[1].b.messages[1].role,'assistant');
 const v=await post('analyze',{image,engine:'cloud',provider:'claude',consent:true,consentProvider:'claude'},u);assert.equal(v.status,200);assert.equal((await v.json()).provider,'claude');
 assert.deepEqual(calls[2].b.messages[0].content[1].source,{type:'base64',media_type:'image/png',data:image.split(',')[1]});
});
