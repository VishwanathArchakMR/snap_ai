// Local, opt-in community. All mutations use the account store's atomic commit.
import {randomBytes} from 'node:crypto';
const id=()=>randomBytes(16).toString('hex');
export function community({read,write,fail,now}){
 const stamp=()=>new Date(now()).toISOString();
 const clean=(value,max,label,empty=false)=>{
  if(typeof value!=='string'||value.length>max||(!empty&&!value.trim()))fail(400,label+' is invalid.');
  return value.trim();
 };
 const lookup=(s,u)=>s.users.find(x=>x.id===u)||fail(404,'Account not found.');
 const data=s=>s.community||{posts:[],messages:[],reports:[]};
 const active=(s,u)=>{const x=lookup(s,u);if(!x.social?.enabled)fail(403,'Enable your community profile first.');return x;};
 const blocked=(s,a,b)=>!!(lookup(s,a).social?.blocked?.includes(b)||lookup(s,b).social?.blocked?.includes(a));
 const visible=(s,a,b)=>!!s.users.find(u=>u.id===b&&u.social?.enabled)&&!blocked(s,a,b);
 const profile=u=>({id:u.id,username:u.username,name:u.social?.name||u.username,bio:u.social?.bio||''});
 const mutate=fn=>{const next=structuredClone(read());next.community=data(next);const result=fn(next,next.community);write(next);return result;};
 function settings(u){
  const x=lookup(read(),u);
  return {enabled:!!x.social?.enabled,name:x.social?.name||x.username,bio:x.social?.bio||'',blocked:(x.social?.blocked||[]).map(id=>{const other=read().users.find(v=>v.id===id);return {id,username:other?.username||'Removed account'};})};
 }
 function update(u,body){
  if(typeof body.enabled!=='boolean')fail(400,'Choose whether to enable community.');
  const name=clean(body.name,60,'Display name'),bio=clean(body.bio,200,'Bio',true);
  mutate(s=>{const x=lookup(s,u);x.social={enabled:body.enabled,name,bio,blocked:x.social?.blocked||[],readAt:x.social?.readAt||''};});
  return settings(u);
 }
 function snapshot(u){
  const s=read(),x=active(s,u),d=data(s);
  const members=s.users.filter(v=>v.id!==u&&visible(s,u,v.id)).map(profile);
  const hidden=new Set(d.reports.filter(r=>r.reporter===u).map(r=>r.target));
  const posts=d.posts.filter(p=>visible(s,u,p.author)&&!hidden.has(p.id)).slice(-50).reverse().map(p=>({id:p.id,author:profile(lookup(s,p.author)),text:p.text,at:p.at,likes:p.likes.filter(v=>visible(s,u,v)).length,liked:p.likes.includes(u),mine:p.author===u}));
  const messages=d.messages.filter(m=>(m.from===u||m.to===u)&&visible(s,u,m.from===u?m.to:m.from)&&!hidden.has(m.id)).slice(-100).map(m=>({id:m.id,from:profile(lookup(s,m.from)),to:profile(lookup(s,m.to)),text:m.text,at:m.at,mine:m.from===u}));
  return {members,posts,messages,unread:messages.filter(m=>!m.mine&&m.at>(x.social.readAt||'')).length};
 }
 function perform(u,action,b){
  active(read(),u);
  return mutate((s,d)=>{
   const x=active(s,u),target=b.target;
   const peer=()=>{if(typeof target!=='string'||target===u||!visible(s,u,target))fail(404,'Member not available.');return target;};
   const post=()=>{const p=d.posts.find(p=>p.id===target&&visible(s,u,p.author));if(!p)fail(404,'Post not found.');return p;};
   const message=()=>{const m=d.messages.find(m=>m.id===target&&(m.from===u||m.to===u)&&visible(s,u,m.from===u?m.to:m.from));if(!m)fail(404,'Message not found.');return m;};
   if(action==='post'){
    if(d.posts.length>=500||d.posts.filter(p=>p.author===u).length>=50)fail(409,'Post limit reached. Delete old posts.');
    d.posts.push({id:id(),author:u,text:clean(b.text,1000,'Post'),at:stamp(),likes:[]});
   }else if(action==='like'){
    const p=post();p.likes=p.likes.includes(u)?p.likes.filter(v=>v!==u):[...p.likes,u];
   }else if(action==='delete-post'){
    const p=post();if(p.author!==u)fail(403,'Only the author can delete a post.');d.posts=d.posts.filter(v=>v.id!==p.id);d.reports=d.reports.filter(v=>v.target!==p.id);
   }else if(action==='message'){
    const to=peer();if(d.messages.length>=2000||d.messages.filter(m=>m.from===u).length>=200)fail(409,'Message limit reached. Delete old messages.');
    d.messages.push({id:id(),from:u,to,text:clean(b.text,1000,'Message'),at:stamp()});
   }else if(action==='delete-message'){
    const m=message();if(m.from!==u)fail(403,'Only the sender can delete a message.');d.messages=d.messages.filter(v=>v.id!==m.id);d.reports=d.reports.filter(v=>v.target!==m.id);
   }else if(action==='block'){
    const other=peer();x.social.blocked=[...new Set([...(x.social.blocked||[]),other])];
   }else if(action==='unblock'){
    x.social.blocked=(x.social.blocked||[]).filter(v=>v!==target);
   }else if(action==='report'){
    const item=b.kind==='post'?post():b.kind==='message'?message():fail(400,'Invalid report type.');
    const author=item.author||item.from;if(author===u)fail(400,'Cannot report your own content.');
    if(!['spam','harassment','other'].includes(b.reason))fail(400,'Invalid reason.');
    if(!d.reports.some(v=>v.reporter===u&&v.target===item.id)){
     if(d.reports.length>=500)fail(409,'Report queue full.');
     d.reports.push({id:id(),reporter:u,author,target:item.id,kind:b.kind,reason:b.reason,at:stamp()});
    }
   }else if(action==='read'){
    x.social.readAt=stamp();
   }else fail(404,'Unknown community action.');
   return {ok:true};
  });
 }
 // Operator-only functions, never exposed through the member HTTP API.
 function moderationQueue(){
  const d=data(read());
  return d.reports.filter(r=>!r.reviewedAt).map(r=>{
   const item=(r.kind==='post'?d.posts:d.messages).find(x=>x.id===r.target);
   return {id:r.id,kind:r.kind,reason:r.reason,at:r.at,target:r.target,text:item?.text??null};
  });
 }
 function moderate(reportId,decision){
  if(!['dismiss','remove'].includes(decision))fail(400,'Choose dismiss or remove.');
  return mutate((s,d)=>{
   const r=d.reports.find(x=>x.id===reportId&&!x.reviewedAt);
   if(!r)fail(404,'Pending report not found.');
   if(decision==='remove'){
    if(r.kind==='post')d.posts=d.posts.filter(p=>p.id!==r.target);
    else d.messages=d.messages.filter(m=>m.id!==r.target);
    // No text or user identifiers in the moderation action record.
    d.reports=d.reports.filter(x=>x.target!==r.target);
   }else{r.reviewedAt=stamp();}
   d.moderationActions=[...(d.moderationActions||[]),{id:id(),decision,at:stamp()}].slice(-500);
   return {ok:true,decision};
  });
 }
 return {settings,update,snapshot,perform,moderationQueue,moderate};
}
export function removeCommunityAccount(s,u){
 if(!s.community)return;
 const d=s.community;
 d.posts=d.posts.filter(p=>p.author!==u).map(p=>({...p,likes:p.likes.filter(v=>v!==u)}));
 d.messages=d.messages.filter(m=>m.from!==u&&m.to!==u);
 d.reports=d.reports.filter(r=>r.reporter!==u&&r.author!==u&&[...d.posts,...d.messages].some(v=>v.id===r.target));
 for(const x of s.users)if(x.social)x.social.blocked=(x.social.blocked||[]).filter(v=>v!==u);
}
