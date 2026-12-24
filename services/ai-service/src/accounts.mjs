import {randomBytes,scryptSync,timingSafeEqual,createHash} from 'node:crypto';
import {community,removeCommunityAccount} from './community.mjs';
import {openRepository} from './repository.mjs';
import {createExecutionLedger,forgetExecutionAccount} from './execution-ledger.mjs';
import {createProviderLedger} from './provider-ledger.mjs';
import {createAssistant} from './assistant.mjs';
import {createProgress} from './progress.mjs';
import {createWellness} from './wellness.mjs';
import {createLearning} from './learning.mjs';
import {createLibrary} from './library.mjs';

export class AccountError extends Error {constructor(status,message){super(message);this.status=status;}}
const fail=(status,message)=>{throw new AccountError(status,message);};
const id=()=>randomBytes(16).toString('hex');
const normalize=value=>typeof value==='string'?value.trim().toLowerCase():'';
const validUser=value=>/^[a-z0-9][a-z0-9_-]{2,31}$/.test(value);
const validPassword=value=>typeof value==='string'&&value.length>=12&&value.length<=128;
const derive=(password,salt)=>scryptSync(password,Buffer.from(salt,'hex'),64);
const token=()=>randomBytes(32).toString('hex');
const digest=value=>createHash('sha256').update(value).digest('hex');
const validToken=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const dummySalt='00000000000000000000000000000000';
export function createStore({dir,now=Date.now,storage='json',key,env=process.env}={}){
  const database=openRepository({dir,storage,key,env});
  let state=database.state;
  function commit(next){database.commit(next);state=next;}
  const lookup=(state,user)=>state.users.find(x=>x.id===user);
  const userFor=(user)=>lookup(state,user)||fail(404,'Account not found.');
  const conversationFor=(state,user,cid)=>lookup(state,user)?.conversations.find(x=>x.id===cid)||fail(404,'Conversation not found.');
  function issueInvite(username){
    username=normalize(username);
    if(!validUser(username)||state.users.some(u=>u.username===username))fail(400,'Choose an available valid username.');
    const next=structuredClone(state),code=token(),expires=now()+86400000;
    next.invites=(next.invites||[]).filter(i=>i.expires>now()&&i.username!==username);
    if(next.invites.length>=20)fail(409,'Pending invitation limit reached.');
    next.invites.push({username,digest:digest(code),expires});commit(next);
    return {username,code,expiresAt:new Date(expires).toISOString()};
  }
  function revokeInvite(username){
    const next=structuredClone(state);next.invites=(next.invites||[]).filter(i=>i.username!==normalize(username));commit(next);
  }
  function register(username,password,{requireInvite=false,invite}={}){
    username=normalize(username);
    if(!validUser(username)||!validPassword(password))fail(400,'Use a 3–32 character username and a 12–128 character password.');
    if(state.users.length>=20)fail(409,'Local account limit reached.');
    if(state.users.some(x=>x.username===username))fail(409,'Username unavailable.');
    const matched=requireInvite&&validToken(invite)?(state.invites||[]).find(i=>i.username===username&&i.expires>now()&&i.digest===digest(invite)):null;
    if(requireInvite&&!matched)fail(403,'Valid unused invitation for this username required.');
    const salt=id(),u={id:id(),username,salt,passwordHash:derive(password,salt).toString('hex'),conversations:[]};
    const next=structuredClone(state);next.users.push(u);next.invites=(next.invites||[]).filter(i=>i.username!==username&&i.expires>now());commit(next);
    return {id:u.id,username:u.username};
  }
  function authenticate(username,password){
    username=normalize(username);
    if(!validUser(username)||!validPassword(password))return null;
    const u=state.users.find(x=>x.username===username);
    const candidate=derive(password,u?.salt||dummySalt);
    if(!timingSafeEqual(candidate,u?Buffer.from(u.passwordHash,'hex'):Buffer.alloc(64))||!u)return null;
    return {id:u.id,username:u.username};
  }
  function sessionIdentity(id){const u=lookup(state,id);return u?{id:u.id,username:u.username,epoch:digest(u.salt+':'+u.passwordHash)}:null;}
  function createConversation(user,title,evidence=null){
    const u=userFor(user);
    if(u.conversations.length>=20)fail(409,'Conversation limit reached. Delete an old conversation.');
    if(typeof title!=='string'||!title.trim()||title.length>100)fail(400,'Title must be 1–100 characters.');
    const c={id:id(),title:title.trim(),updatedAt:new Date(now()).toISOString(),messages:[],...(evidence?{evidence}:{})};
    const next=structuredClone(state);lookup(next,user).conversations.unshift(c);commit(next);return structuredClone(c);
  }
  function list(user){return userFor(user).conversations.map(({id,title,updatedAt,messages})=>({id,title,updatedAt,turns:messages.length/2})).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));}
  function get(user,cid){return structuredClone(conversationFor(state,user,cid));}
  function chatRequest(user,cid,key,fingerprint){
    conversationFor(state,user,cid);
    const row=(userFor(user).chatRequests||[]).find(x=>x.cid===cid&&x.key===key);
    if(!row)return null;
    if(row.fingerprint!==fingerprint)fail(409,'Request ID already used for different content.');
    if(!row.completed)fail(409,'Previous request may have been sent. Refresh the conversation; start a new request only if you accept possible repeat charges.');
    return get(user,cid);
  }
  function claimChat(user,cid,key,fingerprint){
    if(chatRequest(user,cid,key,fingerprint))fail(409,'Request already completed. Refresh conversation.');
    const next=structuredClone(state),u=lookup(next,user);u.chatRequests=u.chatRequests||[];
    if(u.chatRequests.filter(x=>x.cid===cid).length>=64)fail(409,'Request history full. Start a new conversation.');
    u.chatRequests.push({cid,key,fingerprint,completed:false});commit(next);
  }
  function append(user,cid,message,answer,provider,requestKey){
    const c=conversationFor(state,user,cid);
    if(c.messages.length>=40)fail(409,'Conversation is full. Start a new one.');
    const next=structuredClone(state),target=conversationFor(next,user,cid);
    target.messages.push({role:'user',text:message},{role:'assistant',text:answer,...(provider?{provider}:{})});
    if(requestKey!==undefined){const row=lookup(next,user).chatRequests?.find(x=>x.cid===cid&&x.key===requestKey&&!x.completed);if(!row)fail(409,'Chat request claim missing.');row.completed=true;}
    target.updatedAt=new Date(now()).toISOString();commit(next);return structuredClone(target);
  }
  function renameConversation(user,cid,title){conversationFor(state,user,cid);if(typeof title!=='string'||!title.trim()||title.length>100)fail(400,'Title must be 1–100 characters.');const next=structuredClone(state),c=conversationFor(next,user,cid);c.title=title.trim();c.updatedAt=new Date(now()).toISOString();commit(next);return structuredClone(c);}
  function remove(user,cid){conversationFor(state,user,cid);const next=structuredClone(state),u=lookup(next,user);u.conversations=u.conversations.filter(c=>c.id!==cid);if(u.chatRequests)u.chatRequests=u.chatRequests.filter(x=>x.cid!==cid);commit(next);}
  function getPreferences(user){return structuredClone(userFor(user).preferences||{categories:[]});}
  function setPreferences(user,preferences){userFor(user);const next=structuredClone(state);lookup(next,user).preferences=structuredClone(preferences);commit(next);return getPreferences(user);}
  function changePassword(user,newPassword){
    userFor(user);if(!validPassword(newPassword))fail(400,'Use a 12–128 character password.');
    const next=structuredClone(state),u=lookup(next,user);u.salt=id();u.passwordHash=derive(newPassword,u.salt).toString('hex');delete u.recoveryDigest;commit(next);
  }
  function createRecovery(user){
    userFor(user);const code=token(),next=structuredClone(state);lookup(next,user).recoveryDigest=digest(code);commit(next);return {code};
  }
  function recover(username,code,newPassword){
    const u=state.users.find(x=>x.username===normalize(username));
    if(!validToken(code)||!u?.recoveryDigest||!timingSafeEqual(Buffer.from(u.recoveryDigest,'hex'),Buffer.from(digest(code),'hex')))return null;
    changePassword(u.id,newPassword);return {id:u.id,username:u.username};
  }
  function exportAccount(user){
    const u=userFor(user),social=state.community||{posts:[],messages:[],reports:[]};
    return structuredClone({version:1,exportedAt:new Date(now()).toISOString(),username:u.username,preferences:u.preferences||{categories:[]},conversations:u.conversations,assistant:u.assistant||{notes:[],tasks:[],receipts:[]},progress:u.progress||[],documents:u.documents||[],cards:u.cards||[],wellness:u.wellness||null,recentOperations:executionLedger.recent(user),providerUsage:u.providerUsageMonths||{},community:{profile:u.social||null,posts:social.posts.filter(p=>p.author===user).map(({id,text,at})=>({id,text,at})),sentMessages:social.messages.filter(m=>m.from===user).map(({id,to,text,at})=>({id,to,text,at}))}});
  }
  function removeAccount(user){userFor(user);const next=structuredClone(state);next.users=next.users.filter(u=>u.id!==user);removeCommunityAccount(next,user);forgetExecutionAccount(next,user);commit(next);}
  const social=community({read:()=>state,write:commit,fail,now});
  const assistant=createAssistant({read:()=>state,write:commit,fail,now});
  const progress=createProgress({read:()=>state,write:commit,fail,now});
  const library=createLibrary({read:()=>state,write:commit,fail,now});
  const learning=createLearning({read:()=>state,write:commit,fail,now});
  const wellness=createWellness({read:()=>state,write:commit,fail,now});
  const executionLedger=createExecutionLedger({read:()=>state,write:commit,now});
  const providerLedger=createProviderLedger({read:()=>state,write:commit,now});
  return {providerLedger,executionLedger,wellness,learning,library,progress,assistant,register,issueInvite,revokeInvite,createRecovery,recover,authenticate,sessionIdentity,createConversation,list,get,append,chatRequest,claimChat,renameConversation,remove,removeAccount,changePassword,exportAccount,getPreferences,setPreferences,social,ready:database.ready,close:database.close,storageStats:database.stats};
}
