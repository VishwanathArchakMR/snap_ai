import {localCapabilities} from './analysis/local-vision.mjs';
import {providerCapabilities} from './providers.mjs';
export function capabilities(env){
 const local=localCapabilities(env),providers=providerCapabilities(env);
 return {ocr:local.ocr,classification:local.classification,cloudVision:providers.some(p=>p.vision),chat:providers.some(p=>p.chat),planner:!!(env.OPENAI_API_KEY&&(env.SNAP_PLANNER_MODEL||env.SNAP_CHAT_MODEL||env.SNAP_VISION_MODEL))};
}
export function routeIntent(body,env,fail){
 if(typeof body.goal!=='string'||!body.goal.trim()||body.goal.length>500)fail(400,'Enter a request of 1–500 characters.');
 const goal=body.goal.trim(),q=goal.toLowerCase(),caps=capabilities(env),providers=providerCapabilities(env);
 const result=(destination,reason,extra={})=>({destination,reason,input:goal,method:'local-rules',requiresAccount:['chat','assistant','progress','community','library','learning','wellness'].includes(destination),...extra});
 if(/^(?:note|save note|tasks|create tasks|checklist|guide|find guide|search guides|word count|count words|search workspace|find notes|find tasks|calculate|calculator)\s*:|^task summary$/i.test(goal))return result('assistant','An explicit supported workspace command.',{planner:'local'});
 if(/\b(flashcards|flashcard|spaced repetition|review cards|study deck|quiz myself)\b/.test(q))return result('learning','Review your private flashcards and study progress.');
 if(/\b(my documents|my notes document|document library|search documents|ask my documents|study material|study notes|knowledge library)\b/.test(q))return result('library','Search your private documents for source excerpts. Cloud answers require separate consent.');
 if(/\b(scan|photo|image|screenshot|picture|camera|ocr|extract text)\b/.test(q)){
  const text=/\b(ocr|extract text|read text|scan document|scan receipt)\b/.test(q);
  const classify=/\b(identify|classify|recognize|what object)\b/.test(q);
  const engine=text&&caps.ocr?'ocr':classify&&caps.classification?'classification':caps.cloudVision?'cloud':'metadata';
  return result('vision',engine==='metadata'?'No semantic vision engine is configured. You can inspect metadata or configure an engine.':'Open visual understanding with a suggested processing engine.',{engine,requiresCloudConsent:engine==='cloud',...(engine==='cloud'?{provider:providers.find(p=>p.vision)?.id}:{})});
 }
 if(/\b(wellness journal|activity log|log exercise|log activity|sleep log|log sleep|meal journal|meal log|log meals|log meal)\b/.test(q))return result('wellness','Record your own activity, sleep or meal notes privately. No AI or diagnosis.');
 if(/\b(habit|habits|fitness|workout|walking|exercise|progress|check.in|daily goal|track my|nutrition)\b/.test(q))return result('progress','Track a self-chosen personal habit or goal. This does not generate medical or nutrition advice.');
 if(/\b(community|social feed|direct message|post to|connect with)\b/.test(q))return result('community','Open the opt-in community. Nothing is shared automatically.');
 if(/\b(plan my|make a checklist|create a task|organize my|schedule my|to.do|reminder)\b/.test(q))return result('assistant',caps.planner?'Prepare a suggested plan; consent and approval remain required.':'Local commands are available; free-form AI planning needs a configured provider.',{planner:caps.planner?'cloud':'local'});
 if(/\b(find guide|troubleshoot|troubleshooting|wifi|router|local guide)\b/.test(q))return result('discover','Search the local editorial guide catalogue.');
 return result('chat',caps.chat?'Continue in conversational AI. Nothing is sent until you explicitly consent.':'Conversational AI requires a configured provider. Local guides and tools remain available.',{provider:providers.find(p=>p.chat)?.id});
}
