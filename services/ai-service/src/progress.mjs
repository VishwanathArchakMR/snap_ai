import {randomBytes} from 'node:crypto';
export const GOAL_CATEGORIES=Object.freeze(['activity','learning','wellbeing','personal']);
const day=ms=>new Date(ms).toISOString().slice(0,10);
const offset=(date,n)=>day(Date.parse(date+'T00:00:00Z')+n*86400000);
export function createProgress({read,write,fail,now=Date.now}){
 const account=(s,u)=>s.users.find(x=>x.id===u)||fail(404,'Account not found.');
 const records=(s,u)=>account(s,u).progress||[];
 function snapshot(u){
  const today=day(now());
  const goals=records(read(),u).map(g=>{
   const days=new Set(g.days),last7=Array.from({length:7},(_,i)=>offset(today,i-6)).map(date=>({date,done:days.has(date)}));
   let streak=0,cursor=days.has(today)?today:offset(today,-1);
   while(streak<90&&days.has(cursor)){streak++;cursor=offset(cursor,-1);}
   return {id:g.id,title:g.title,category:g.category,createdAt:g.createdAt,todayDone:days.has(today),last7,streak,checkinsLast7:last7.filter(x=>x.done).length};
  });
  return {today,goals,completedToday:goals.filter(g=>g.todayDone).length,notice:'Private self-reported habit check-ins. Dates use UTC. No health diagnosis, calorie estimate or medical recommendation.'};
 }
 function change(u,action,b){
  const next=structuredClone(read()),owner=account(next,u);owner.progress=records(next,u);
  const goals=owner.progress,today=day(now());
  if(action==='create'){
   if(typeof b.title!=='string'||!b.title.trim()||b.title.length>80||!GOAL_CATEGORIES.includes(b.category))fail(400,'Enter a goal of 1–80 characters and valid category.');
   if(goals.length>=20)fail(409,'Goal limit reached. Remove an old goal.');
   goals.push({id:randomBytes(16).toString('hex'),title:b.title.trim(),category:b.category,createdAt:new Date(now()).toISOString(),days:[]});
  }else{
   const goal=goals.find(g=>g.id===b.id);if(!goal)fail(404,'Goal not found.');
   if(action==='check-in'){
    if(typeof b.done!=='boolean')fail(400,'Choose completed or not completed.');
    // A date is supplied by the client to avoid applying a stale screen after midnight.
    if(b.date!==today)fail(409,'The day changed. Refresh before checking in.');
    goal.days=goal.days.filter(d=>d>=offset(today,-89)&&d<=today&&d!==today);
    if(b.done)goal.days.push(today);
    goal.days.sort();
   }else if(action==='delete')owner.progress=goals.filter(g=>g.id!==goal.id);
   else fail(404,'Unknown progress action.');
  }
  write(next);return snapshot(u);
 }
 return {snapshot,change};
}
