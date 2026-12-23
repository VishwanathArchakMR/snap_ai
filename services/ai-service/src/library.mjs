import {randomBytes} from 'node:crypto';
import {terms,rank} from './retrieval.mjs';
export function createLibrary({read,write,fail,now=Date.now}){
 const owner=(s,u)=>s.users.find(x=>x.id===u)||fail(404,'Account not found.');
 const docs=(s,u)=>owner(s,u).documents||[];
 const meta=({id,title,text,createdAt,source,tags=[],updatedAt})=>({id,title,characters:text.length,createdAt,source,tags,...(updatedAt?{updatedAt}:{})});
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
 function update(u,body){
  get(u,body.id);if(typeof body.title!=='string'||!body.title.trim()||body.title.length>100||!Array.isArray(body.tags)||body.tags.length>8||body.tags.some(t=>typeof t!=='string'||!t.trim()||t.length>30))fail(400,'Title and up to eight short tags required.');
  const next=structuredClone(read()),d=docs(next,u).find(d=>d.id===body.id);d.title=body.title.trim();d.tags=[...new Set(body.tags.map(t=>t.trim().toLowerCase()))];d.updatedAt=new Date(now()).toISOString();write(next);return meta(d);
 }
 function get(u,id){const d=docs(read(),u).find(d=>d.id===id);if(!d)fail(404,'Document not found.');return {...meta(d),text:d.text};}
 function exportAll(u){return {version:1,exportedAt:new Date(now()).toISOString(),documents:docs(read(),u).map(d=>({...meta(d),text:d.text}))};}
 function remove(u,id){get(u,id);const next=structuredClone(read());const account=owner(next,u);account.documents=docs(next,u).filter(d=>d.id!==id);if(account.cards)account.cards=account.cards.filter(c=>c.source?.documentId!==id);write(next);return list(u);}
 function passages(u,documentId){
  const selected=documentId===undefined||documentId===null?docs(read(),u):[get(u,documentId)];
  const chunks=[];
  for(const d of selected){
   const lines=d.text.split('\n');let start=0;
   // Bounded exact excerpts with stable line references, including long lines.
   while(start<lines.length){
    let end=start,length=0;
    while(end<lines.length&&end-start<12&&length+lines[end].length+1<=900){length+=lines[end].length+1;end++;}
    if(end===start){
     const line=lines[start];for(let off=0;off<line.length;off+=700)chunks.push({documentId:d.id,title:d.title,startLine:start+1,endLine:start+1,offset:off,text:line.slice(off,off+900)});
     start++;
    }else{const text=lines.slice(start,end).join('\n');if(text.trim())chunks.push({documentId:d.id,title:d.title,startLine:start+1,endLine:end,offset:0,text});start=end;}
   }
  }
  return chunks;
 }
 function search(u,query,documentId){
  if(typeof query!=='string'||!query.trim()||query.length>500)fail(400,'Enter a question of 1–500 characters.');
  if(!terms(query).length)return {query,results:[],notice:'No searchable terms. Try a more specific question.'};
  const ranked=rank(passages(u,documentId),query);
  return {query,results:ranked.map((c,i)=>({...c,ref:'S'+(i+1)})),notice:ranked.length?'Local BM25 lexical retrieval; excerpts are exact source text, not generated answers.':'No sufficiently matching source excerpts. Try a more specific question.'};
 }
 return {list,add,get,remove,search,passages,update,exportAll};
}
