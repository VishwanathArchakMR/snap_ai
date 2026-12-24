import {priceCatalog,estimateMicroUsd} from './provider-usage.mjs';
// Provider endpoints and model IDs are server-owned. No cross-provider fallback.
export class ProviderError extends Error {constructor(status,message){super(message);this.status=status;}}
export const PROVIDERS=Object.freeze(['openai','gemini','claude']);
const config={
 openai:{key:'OPENAI_API_KEY',chat:'SNAP_CHAT_MODEL',vision:'SNAP_VISION_MODEL'},
 gemini:{key:'GEMINI_API_KEY',chat:'SNAP_GEMINI_CHAT_MODEL',vision:'SNAP_GEMINI_VISION_MODEL'},
 claude:{key:'ANTHROPIC_API_KEY',chat:'SNAP_CLAUDE_CHAT_MODEL',vision:'SNAP_CLAUDE_VISION_MODEL'}
};
function configured(env,id,task){
 const c=config[id];const model=env[c[task]]||(task==='chat'?env[c.vision]:'');
 return typeof env[c.key]==='string'&&!!env[c.key].trim()&&typeof model==='string'&&/^[a-zA-Z0-9._-]{1,150}$/.test(model)?{key:env[c.key],model}:null;
}
export function providerCapabilities(env){
 return PROVIDERS.map(id=>({id,chat:!!configured(env,id,'chat'),vision:!!configured(env,id,'vision')}));
}
export function routingPolicy(env){
 const mode=env.SNAP_ROUTING_POLICY||'cost';if(!['cost','latency','quality'].includes(mode))throw Error('Invalid routing policy.');
 const raw=env.SNAP_MODEL_EVALUATIONS_JSON||'[]';
 if(typeof raw!=='string'||raw.length>16000)throw Error('Invalid model evaluations.');
 const rows=JSON.parse(raw),scores=new Map();
 if(!Array.isArray(rows)||rows.length>100)throw Error('Invalid model evaluations.');
 for(const x of rows){
  if(!PROVIDERS.includes(x?.provider)||typeof x.model!=='string'||! /^[a-zA-Z0-9._-]{1,150}$/.test(x.model)||!['chat','vision'].includes(x.task)||!Number.isFinite(x.score)||x.score<0||x.score>1||!Number.isInteger(x.samples)||x.samples<20)throw Error('Invalid model evaluation.');
  const k=x.provider+':'+x.model+':'+x.task;if(scores.has(k))throw Error('Duplicate model evaluation.');scores.set(k,x.score);
 }
 return {mode,scores};
}
export function suggestProvider(env,task,health={}){
 const prices=priceCatalog(env),{mode,scores}=routingPolicy(env);
 const candidates=PROVIDERS.flatMap(id=>{
  const c=configured(env,id,task),h=health[id];if(!c||h?.available===false)return [];
  return [{id,cost:estimateMicroUsd({input:2000,output:700},prices.get(id+':'+c.model)),quality:scores.get(id+':'+c.model+':'+task),latency:h?.successes>=3&&Number.isFinite(h.latencyMs)?h.latencyMs:null}];
 });
 // Use only comparable evidence. A missing measurement is not a low score.
 if(candidates.length&&candidates.every(c=>c.cost!==null))candidates.sort((a,b)=>a.cost-b.cost);
 if(mode==='latency'&&candidates.every(c=>c.latency!==null))candidates.sort((a,b)=>a.latency-b.latency);
 if(mode==='quality'&&candidates.every(c=>c.quality!==undefined))candidates.sort((a,b)=>b.quality-a.quality);
 return candidates[0]?.id;
}
export function selectProvider(value='openai'){
 if(!PROVIDERS.includes(value))throw new ProviderError(400,'Unknown AI provider.');
 return value;
}
export function providerConsent(provider,consent,consentProvider){
 if(consent!==true||(consentProvider!==undefined&&consentProvider!==provider)||(provider!=='openai'&&consentProvider!==provider))throw new ProviderError(400,'Explicit consent for the selected AI provider is required.');
}
export async function generate({provider='openai',task='chat',instructions,messages,image,maxTokens=700},{env=process.env,fetchImpl=fetch}={}){
 provider=selectProvider(provider);
 if(!['chat','vision'].includes(task))throw new ProviderError(400,'Unsupported model task.');
 const c=configured(env,provider,task);
 if(!c)throw new ProviderError(503,'Selected AI provider or model is not configured. No request sent.');
 const last=messages.length-1;
 const parts=image?{mime:image.slice(5,image.indexOf(';')),data:image.slice(image.indexOf(',')+1)}:null;
 let url,headers={'Content-Type':'application/json'},body;
 if(provider==='openai'){
  url='https://api.openai.com/v1/responses';headers.Authorization='Bearer '+c.key;
  const input=messages.map(m=>({role:m.role,content:m.text}));
  if(parts)input[last].content=[{type:'input_text',text:messages[last].text},{type:'input_image',image_url:image}];
  body={model:c.model,store:false,max_output_tokens:maxTokens,instructions,input};
 }else if(provider==='gemini'){
  url='https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(c.model)+':generateContent';headers['x-goog-api-key']=c.key;
  const contents=messages.map((m,i)=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.text},...(parts&&i===last?[{inlineData:{mimeType:parts.mime,data:parts.data}}]:[])]}));
  body={systemInstruction:{parts:[{text:instructions}]},contents,generationConfig:{maxOutputTokens:maxTokens}};
 }else{
  url='https://api.anthropic.com/v1/messages';headers['x-api-key']=c.key;headers['anthropic-version']='2023-06-01';
  body={model:c.model,max_tokens:maxTokens,system:instructions,messages:messages.map((m,i)=>({role:m.role,content:[{type:'text',text:m.text},...(parts&&i===last?[{type:'image',source:{type:'base64',media_type:parts.mime,data:parts.data}}]:[])]}))};
 }
 let response,result;
 try{response=await fetchImpl(url,{method:'POST',headers,redirect:'error',signal:AbortSignal.timeout(30000),body:JSON.stringify(body)});if(!response.ok)throw Error('provider status');result=await response.json();}catch(error){if(error instanceof ProviderError)throw error;throw new ProviderError(502,'Selected AI provider unavailable. No fallback attempted.');}
 let blocks;
 if(provider==='openai')blocks=(Array.isArray(result?.output)?result.output:[]).flatMap(x=>x?.type==='message'&&Array.isArray(x.content)?x.content:[]).filter(x=>x?.type==='output_text');
 else if(provider==='gemini')blocks=(Array.isArray(result?.candidates?.[0]?.content?.parts)?result.candidates[0].content.parts:[]).filter(x=>x?.thought!==true);
 else blocks=(Array.isArray(result?.content)?result.content:[]).filter(x=>x?.type==='text');
 const text=blocks.map(x=>x?.text).filter(x=>typeof x==='string').join('\n').trim();
 if(!text)throw new ProviderError(502,'Selected AI provider returned no text.');
 return {text:text.slice(0,8000),provider,model:c.model};
}
