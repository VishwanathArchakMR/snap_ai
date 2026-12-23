const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<=100000000;
export function parseUsage(provider,raw){
 const v=provider==='gemini'?raw?.usageMetadata:raw?.usage;
 const embedding=provider==='openai'&&raw?.object==='list'&&Array.isArray(raw?.data)&&raw.data.every(x=>x?.object==='embedding');
 const input=provider==='gemini'?v?.promptTokenCount:embedding?v?.prompt_tokens:v?.input_tokens;
 const output=provider==='gemini'?v?.candidatesTokenCount:embedding?0:v?.output_tokens;
 if(!valid(input)||!valid(output))return null;
 // Anthropic reports cached input separately; Gemini thinking can be billed as output.
 const extraInput=provider==='claude'?[v.cache_creation_input_tokens??0,v.cache_read_input_tokens??0]:[];
 const extraOutput=provider==='gemini'?[v.thoughtsTokenCount??0]:[];
 if(![...extraInput,...extraOutput].every(valid))return null;
 return {input:input+extraInput.reduce((a,b)=>a+b,0),output:output+extraOutput.reduce((a,b)=>a+b,0)};
}
export function priceCatalog(env){
 const raw=env.SNAP_MODEL_PRICES_JSON;if(!raw)return new Map();
 if(typeof raw!=='string'||raw.length>16000)throw Error('Invalid model price catalog.');
 const data=JSON.parse(raw);
 if(!Array.isArray(data)||data.length>100)throw Error('Invalid model price catalog.');
 const entries=new Map();
 for(const row of data){
  if(!['openai','gemini','claude'].includes(row?.provider)||typeof row.model!=='string'||! /^[a-zA-Z0-9._-]{1,150}$/.test(row.model)||!Number.isSafeInteger(row.inputMicroUsdPerMillion)||row.inputMicroUsdPerMillion<0||row.inputMicroUsdPerMillion>1000000000||!Number.isSafeInteger(row.outputMicroUsdPerMillion)||row.outputMicroUsdPerMillion<0||row.outputMicroUsdPerMillion>1000000000)throw Error('Invalid model price entry.');
  const key=row.provider+':'+row.model;if(entries.has(key))throw Error('Duplicate model price.');entries.set(key,row);
 }
 return entries;
}
export function estimateMicroUsd(usage,price){
 if(!usage||!price)return null;
 return Number((BigInt(usage.input)*BigInt(price.inputMicroUsdPerMillion)+BigInt(usage.output)*BigInt(price.outputMicroUsdPerMillion)+999999n)/1000000n);
}
export function createUsageMetrics(env,onRecord=()=>{}){
 const prices=priceCatalog(env),counters=Object.fromEntries(['openai','gemini','claude'].map(p=>[p,{responses:0,unknownUsage:0,inputTokens:0,outputTokens:0,estimatedMicroUsd:0,unpriced:0}]));
 return {record(provider,model,raw){
  const c=counters[provider],usage=parseUsage(provider,raw),cost=estimateMicroUsd(usage,prices.get(provider+':'+model));
  const delta={responses:1,unknownUsage:usage?0:1,inputTokens:usage?.input??0,outputTokens:usage?.output??0,estimatedMicroUsd:cost??0,unpriced:usage&&cost===null?1:0};
  onRecord(provider,delta);
  for(const key of Object.keys(delta))c[key]+=delta[key];
 },snapshot:()=>structuredClone(counters)};
}
