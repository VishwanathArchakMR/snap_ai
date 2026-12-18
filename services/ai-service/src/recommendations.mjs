import {readFileSync} from 'node:fs';
import {AccountError} from './accounts.mjs';
const catalogue=JSON.parse(readFileSync(new URL('../../../ai-ml/knowledge-base/databases/context/pilot-guides.json',import.meta.url),'utf8'));
export const CATEGORIES=Object.freeze(['technology','learning','food','shopping','everyday']);
const stop=new Set('a an the is are was were to of and or for with on in at as be it this that these those my your i me you what how can could should would do does please help about want need tell from by not no so have has some using use more best'.split(' '));
function terms(s){return [...new Set((s.toLowerCase().match(/[a-z0-9]+/g)||[]).filter(w=>w.length>1&&!stop.has(w)))];}
export function validatePreferences(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||!Array.isArray(value.categories)||value.categories.length>CATEGORIES.length||value.categories.some(x=>!CATEGORIES.includes(x)))throw new AccountError(400,'Choose valid recommendation categories.');
 return {categories:[...new Set(value.categories)]};
}
const indexed=catalogue.entries.map(entry=>({entry,keywords:new Set(entry.tags.flatMap(terms)),title:new Set(terms(entry.title))}));
export function recommend(query,preferences={categories:[]}){
 if(typeof query!=='string'||!query.trim()||query.length>1000)throw new AccountError(400,'Enter a query of 1–1000 characters.');
 const {categories}=validatePreferences(preferences);
 const q=terms(query);
 const ranked=indexed.map(({entry,keywords,title})=>{
   const matched=q.filter(t=>keywords.has(t)||title.has(t));
   const lexical=matched.reduce((n,t)=>n+(title.has(t)?3:2),0);
   // Preference is only a tie-breaking signal; no match means no recommendation.
   const score=lexical+(categories.includes(entry.category)?0.25:0);
   return {entry,matched,lexical,score};
 }).filter(x=>x.lexical>=2&&x.matched.length/Math.max(q.length,1)>=0.15)
 .sort((a,b)=>b.score-a.score||b.matched.length-a.matched.length||a.entry.id.localeCompare(b.entry.id));
 const results=ranked.slice(0,3).map(({entry,matched})=>({id:entry.id,title:entry.title,category:entry.category,evidence:entry.evidence,actions:entry.actions,matchedTerms:matched,preferred:categories.includes(entry.category),source:{version:catalogue.version,path:'ai-ml/knowledge-base/databases/context/pilot-guides.json',entryId:entry.id,provenance:catalogue.provenance}}));
 return {mode:'local-retrieval',language:'en',catalogueVersion:catalogue.version,results,notice:results.length?'Suggestions retrieved from the small local editorial catalogue. Verify important details independently. No image or external request was made.':'No relevant local guide found. Try a clearer English query or consult a suitable source. No answer was invented.'};
}
export function getGuide(id){const e=catalogue.entries.find(x=>x.id===id);if(!e)throw new AccountError(404,'Guide not found.');return {...e,version:catalogue.version,provenance:catalogue.provenance};}
