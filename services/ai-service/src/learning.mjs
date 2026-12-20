import {randomBytes} from 'node:crypto';
const DAY=86400000;
export function createLearning({read,write,fail,now=Date.now}){
 const owner=(s,u)=>s.users.find(x=>x.id===u)||fail(404,'Account not found.');
 const cards=(s,u)=>owner(s,u).cards||[];
 const stamp=()=>new Date(now()).toISOString();
 const clean=(v,max,label)=>{if(typeof v!=='string'||!v.trim()||v.length>max)fail(400,label+' is required and must be at most '+max+' characters.');return v.trim();};
 const lookup=(s,u,id)=>cards(s,u).find(c=>c.id===id)||fail(404,'Flashcard not found.');
 function add(u,b,source=null){
  const front=clean(b.front,500,'Question'),back=clean(b.back,1500,'Answer'),deck=clean(b.deck,60,'Deck');
  const next=structuredClone(read()),user=owner(next,u);user.cards=cards(next,u);
  if(user.cards.length>=100)fail(409,'Flashcard limit reached.');
  if(user.cards.some(c=>c.front===front&&c.deck===deck))fail(409,'Question already exists in this deck.');
  const card={id:randomBytes(16).toString('hex'),front,back,deck,createdAt:stamp(),dueAt:stamp(),intervalDays:0,reviews:0,...(source?{source}:{})};
  user.cards.push(card);write(next);return structuredClone(card);
 }
 function edit(u,b){
  const old=lookup(read(),u,b.id),front=clean(b.front,500,'Question'),deck=clean(b.deck,60,'Deck'),back=old.source?old.back:clean(b.back,1500,'Answer');
  if(cards(read(),u).some(c=>c.id!==old.id&&c.front===front&&c.deck===deck))fail(409,'Question already exists in this deck.');
  const next=structuredClone(read()),c=lookup(next,u,b.id);if(c.front!==front||c.back!==back){c.dueAt=stamp();c.intervalDays=0;}c.front=front;c.back=back;c.deck=deck;c.revision=(c.revision??c.reviews)+1;c.updatedAt=stamp();write(next);return structuredClone(c);
 }
 function stats(u){const all=cards(read(),u),decks=[...new Set(all.map(c=>c.deck))].sort();return {total:all.length,due:all.filter(c=>Date.parse(c.dueAt)<=now()).length,reviews:all.reduce((n,c)=>n+c.reviews,0),decks:decks.map(deck=>{const cs=all.filter(c=>c.deck===deck);return {deck,total:cs.length,due:cs.filter(c=>Date.parse(c.dueAt)<=now()).length,reviewed:cs.filter(c=>c.reviews>0).length};})};}
 function list(u){return structuredClone(cards(read(),u));}
 function remove(u,id){lookup(read(),u,id);const next=structuredClone(read());owner(next,u).cards=cards(next,u).filter(c=>c.id!==id);write(next);return list(u);}
 function due(u,deck){if(deck!==undefined&&(typeof deck!=='string'||deck.length>60))fail(400,'Invalid deck.');return list(u).filter(c=>(!deck||c.deck===deck)&&Date.parse(c.dueAt)<=now()).sort((a,b)=>a.dueAt.localeCompare(b.dueAt)||a.id.localeCompare(b.id));}
 function review(u,b){
  const old=lookup(read(),u,b.id);
  if(!['again','hard','good','easy'].includes(b.rating)||b.reviews!==(old.revision??old.reviews))fail(409,'Review changed or rating invalid. Refresh the deck.');
  if(Date.parse(old.dueAt)>now())fail(409,'Card is not due yet.');
  const next=structuredClone(read()),card=lookup(next,u,b.id),prior=card.intervalDays||1;
  const days=b.rating==='again'?0:b.rating==='hard'?Math.max(1,Math.round(prior*1.2)):b.rating==='good'?Math.max(1,prior*2):Math.max(3,prior*3);
  card.intervalDays=Math.min(days,180);card.dueAt=new Date(now()+(days===0?10*60000:card.intervalDays*DAY)).toISOString();
  card.revision=(card.revision??card.reviews)+1;card.reviews++;card.lastReviewedAt=stamp();card.lastRating=b.rating;write(next);return structuredClone(card);
 }
 return {add,list,remove,due,review,stats,edit};
}
