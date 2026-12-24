import test from 'node:test';import assert from 'node:assert/strict';
import {parseUsage,priceCatalog,estimateMicroUsd,createUsageMetrics} from '../src/provider-usage.mjs';
import {suggestProvider} from '../src/providers.mjs';
const prices=[{provider:'openai',model:'a',inputMicroUsdPerMillion:1000000,outputMicroUsdPerMillion:3000000},{provider:'gemini',model:'b',inputMicroUsdPerMillion:100000,outputMicroUsdPerMillion:200000}];
test('provider usage normalizes reported counts and unknown fields never become zero cost',()=>{
 assert.deepEqual(parseUsage('openai',{usage:{input_tokens:10,output_tokens:20}}),{input:10,output:20});
 assert.deepEqual(parseUsage('gemini',{usageMetadata:{promptTokenCount:10,candidatesTokenCount:20,thoughtsTokenCount:5}}),{input:10,output:25});
 assert.deepEqual(parseUsage('claude',{usage:{input_tokens:10,output_tokens:20,cache_read_input_tokens:5}}),{input:15,output:20});
 assert.equal(parseUsage('openai',{}),null);assert.equal(estimateMicroUsd(null,prices[0]),null);
 const m=createUsageMetrics({SNAP_MODEL_PRICES_JSON:JSON.stringify(prices)});m.record('openai','a',{usage:{input_tokens:1000,output_tokens:1000}});m.record('openai','a',{});m.record('claude','unknown',{usage:{input_tokens:1,output_tokens:2}});
 assert.equal(m.snapshot().openai.estimatedMicroUsd,4000);assert.equal(m.snapshot().openai.unknownUsage,1);assert.equal(m.snapshot().claude.unpriced,1);
});
test('routing suggests only configured models, compares costs only with a full price catalog',()=>{
 const env={OPENAI_API_KEY:'x',SNAP_CHAT_MODEL:'a',GEMINI_API_KEY:'x',SNAP_GEMINI_CHAT_MODEL:'b'};
 assert.equal(suggestProvider(env,'chat'),'openai');assert.equal(suggestProvider({...env,SNAP_MODEL_PRICES_JSON:JSON.stringify(prices)},'chat'),'gemini');assert.equal(suggestProvider(env,'vision'),undefined);
 assert.throws(()=>priceCatalog({SNAP_MODEL_PRICES_JSON:JSON.stringify([prices[0],prices[0]])}),/Duplicate/);
});

test('routing excludes open circuits and uses only complete comparable quality or latency evidence',()=>{
 const env={OPENAI_API_KEY:'x',SNAP_CHAT_MODEL:'a',GEMINI_API_KEY:'x',SNAP_GEMINI_CHAT_MODEL:'b',SNAP_ROUTING_POLICY:'latency'};
 const health={openai:{available:true,successes:5,latencyMs:900},gemini:{available:true,successes:4,latencyMs:200}};
 assert.equal(suggestProvider(env,'chat',health),'gemini');
 assert.equal(suggestProvider(env,'chat',{...health,gemini:{...health.gemini,available:false}}),'openai');
 assert.equal(suggestProvider(env,'chat',{...health,gemini:{...health.gemini,successes:1}}),'openai');
 const quality={...env,SNAP_ROUTING_POLICY:'quality',SNAP_MODEL_EVALUATIONS_JSON:JSON.stringify([{provider:'openai',model:'a',task:'chat',score:.7,samples:30},{provider:'gemini',model:'b',task:'chat',score:.9,samples:30}])};
 assert.equal(suggestProvider(quality,'chat',health),'gemini');assert.equal(suggestProvider(quality,'chat',{openai:{available:false},gemini:{available:false}}),undefined);
 assert.throws(()=>suggestProvider({...quality,SNAP_MODEL_EVALUATIONS_JSON:'[{"provider":"openai","model":"a","task":"chat","score":0.5,"samples":1}]'},'chat'));
});
