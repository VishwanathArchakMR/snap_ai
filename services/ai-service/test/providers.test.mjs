import test from 'node:test';import assert from 'node:assert/strict';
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
