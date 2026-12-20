import {randomBytes,createHash} from 'node:crypto';
const tokens=text=>text.toLowerCase().normalize('NFC').match(/[\p{L}\p{N}]+/gu)||[];
const stop=new Set('a an the is are was were of to in for and or on with what how which who where when why do does did me my i please explain tell about this that it from be as can you'.split(' '));
const terms=text=>tokens(text).filter(t=>t.length>1&&!stop.has(t));
const sha=text=>createHash('sha256').update(text).digest('hex');
export function createLibrary({read,write,fail,now=Date.now}){
 const owner=(s,u)=>s.users.find(x=>x.id===u)||fail(404,'Account not found.');
 const docs=(s,u)=>owner(s,u).documents||[];
 const meta=({id,title,text,createdAt,source})=>({id,title,characters:text.length,createdAt,source});
 const list=u=>docs(read(),u).map(meta);
 function add(u,body,source='text'){
  const {title,text}=body;
  if(typeof title!=='string'||!title.trim()||title.length>100||typeof text!=='string'||!text.trim()||text.length>60000||text.includes('\0'))fail(400,'Enter a title of 1–100 characters and plain text of 1–60,000 characters.');
  const normalized=text.replace(/\r\n?/g,'\n').trim(),next=structuredClone(read()),user=owner(next,u);
  user.documents=docs(next,u);
  if(user.documents.length>=20||user.documents.reduce((n,d)=>n+d.text.length,0)+normalized.length>300000)fail(409,'Private library limit reached. Delete an old document.');
  if(user.documents.some(d=>d.text===normalized))fail(409,'This document text already exists.');
  const d={id:randomBytes(16).toString('hex'),title:title.trim(),text:normalized,source,createdAt:new Date(now()).toISOString()};
  user.documents.unshift(d);write(next);return meta(d);
 }
 function get(u,id){const d=docs(read(),u).find(d=>d.id===id);if(!d)fail(404,'Document not found.');return {...meta(d),text:d.text};}
 function remove(u,id){get(u,id);const next=structuredClone(read());owner(next,u).documents=docs(next,u).filter(d=>d.id!==id);write(next);return list(u);}
 function search(u,query,documentId){
  if(typeof query!=='string'||!query.trim()||query.length>500)fail(400,'Enter a question of 1–500 characters.');
  const selected=documentId===undefined||documentId===null?docs(read(),u):[get(u,documentId)];
  const q=[...new Set(terms(query))];
  if(!q.length)return {query,results:[],notice:'No searchable terms. Try a more specific question.'};
  const chunks=[];
  for(const d of selected){
   const lines=d.text.split('\n');let start=0;
   // Bounded exact excerpts with stable line references, including long lines.
   while(start<lines.length){
    let end=start,length=0;
    while(end<lines.length&&end-start<12&&length+lines[end].length+1<=900){length+=lines[end].length+1;end++;}
    if(end===start){
     const line=lines[start];for(let off=0;off<line.length;off+=700)chunks.push({documentId:d.id,title:d.title,startLine:start+1,endLine:start+1,offset:off,text:line.slice(off,off+900),digest:sha(d.text)});
     start++;
    }else{const text=lines.slice(start,end).join('\n');if(text.trim())chunks.push({documentId:d.id,title:d.title,startLine:start+1,endLine:end,offset:0,text,digest:sha(d.text)});start=end;}
   }
  }
  const ranked=chunks.map(c=>{const ts=terms(c.text),counts=new Map();for(const term of ts)counts.set(term,(counts.get(term)||0)+1);const matched=q.filter(term=>counts.has(term));const score=matched.length+matched.reduce((n,term)=>n+Math.min(counts.get(term),3)*0.1,0);return {...c,matched,score};}).filter(c=>c.matched.length>=Math.min(2,q.length)).sort((a,b)=>b.score-a.score||a.documentId.localeCompare(b.documentId)||a.startLine-b.startLine||a.offset-b.offset).slice(0,5);
  return {query,results:ranked.map(({digest,...c},i)=>({...c,ref:'S'+(i+1)})),notice:ranked.length?'Local lexical retrieval; excerpts are exact source text, not generated answers.':'No sufficiently matching source excerpts. Try a more specific question.'};
 }
 return {list,add,get,remove,search};
}
