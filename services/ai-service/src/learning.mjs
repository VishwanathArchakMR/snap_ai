import {randomBytes} from 'node:crypto';
const DAY=86400000;
export function createLearning({read,write,fail,now=Date.now}){
 const owner=(s,u)=>s.users.find(x=>x.id===u)||fail(404,'Account not found.');
 const cards=(s,u)=>owner(s,u).cards||[];
 const stamp=()=>new Date(now()).toISOString();
 const clean=(v,max,label)=>{if(typeof v!=='string'||!v.trim()||v.length>max)fail(400,label+' is required and must be at most '+max+' characters.');return v.trim();};
 const lookup=(s,u,id)=>cards(s,u).find(c=>c.id===id)||fail(404,'Flashcard not found.');
 function add(u,b){
  const front=clean(b.front,500,'Question'),back=clean(b.back,1500,'Answer'),deck=clean(b.deck,60,'Deck');
  const next=structuredClone(read()),user=owner(next,u);user.cards=cards(next,u);
  if(user.cards.length>=100)fail(409,'Flashcard limit reached.');
  if(user.cards.some(c=>c.front===front&&c.deck===deck))fail(409,'Question already exists in this deck.');
  const card={id:randomBytes(16).toString('hex'),front,back,deck,createdAt:stamp(),dueAt:stamp(),intervalDays:0,reviews:0};
  user.cards.push(card);write(next);return structuredClone(card);
 }
 function list(u){return structuredClone(cards(read(),u));}
 function remove(u,id){lookup(read(),u,id);const next=structuredClone(read());owner(next,u).cards=cards(next,u).filter(c=>c.id!==id);write(next);return list(u);}
 return {add,list,remove};
}
