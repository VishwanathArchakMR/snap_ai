import {randomBytes,scryptSync,timingSafeEqual,createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,renameSync,unlinkSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {community,removeCommunityAccount} from './community.mjs';
import {openSQLite,SQLITE_FILE,validateState} from './sqlite-store.mjs';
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
export function createStore({dir,now=Date.now,storage='json',key}={}){
  if(!['json','sqlite'].includes(storage))throw Error('Unsupported SNAP_STORAGE.');
  if(key&&storage!=='sqlite')throw Error('SNAP_DATA_KEY requires SQLite storage.');
  const database=storage==='sqlite'?openSQLite(dir,{key}):null;
  if(!database&&dir&&existsSync(join(dir,SQLITE_FILE)))throw Error('SQLite store exists; use SNAP_STORAGE=sqlite to prevent stale JSON writes.');
  const path=dir?join(dir,'accounts.json'):null;
  let state={version:1,users:[]};
  if(database)state=database.state;
  else if(path){
    mkdirSync(dir,{recursive:true,mode:0o700});
    try{state=JSON.parse(readFileSync(path,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
    validateState(state);
  }
  function commit(next){
    if(database)database.commit(next);
    else if(path){
      const tmp=path+'.'+id()+'.tmp';
      try{writeFileSync(tmp,JSON.stringify(next),{mode:0o600,flag:'wx'});renameSync(tmp,path);}
      catch(e){try{unlinkSync(tmp);}catch{}throw e;}
    }
    state=next;
  }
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
  function createConversation(user,title,evidence=null){
    const u=userFor(user);
    if(u.conversations.length>=20)fail(409,'Conversation limit reached. Delete an old conversation.');
    if(typeof title!=='string'||!title.trim()||title.length>100)fail(400,'Title must be 1–100 characters.');
    const c={id:id(),title:title.trim(),updatedAt:new Date(now()).toISOString(),messages:[],...(evidence?{evidence}:{})};
    const next=structuredClone(state);lookup(next,user).conversations.unshift(c);commit(next);return structuredClone(c);
  }
  function list(user){return userFor(user).conversations.map(({id,title,updatedAt,messages})=>({id,title,updatedAt,turns:messages.length/2})).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));}
  function get(user,cid){return structuredClone(conversationFor(state,user,cid));}
  function append(user,cid,message,answer,provider){
    const c=conversationFor(state,user,cid);
    if(c.messages.length>=40)fail(409,'Conversation is full. Start a new one.');
    const next=structuredClone(state),target=conversationFor(next,user,cid);
    target.messages.push({role:'user',text:message},{role:'assistant',text:answer,...(provider?{provider}:{})});
    target.updatedAt=new Date(now()).toISOString();commit(next);return structuredClone(target);
  }
  function renameConversation(user,cid,title){conversationFor(state,user,cid);if(typeof title!=='string'||!title.trim()||title.length>100)fail(400,'Title must be 1–100 characters.');const next=structuredClone(state),c=conversationFor(next,user,cid);c.title=title.trim();c.updatedAt=new Date(now()).toISOString();commit(next);return structuredClone(c);}
  function remove(user,cid){conversationFor(state,user,cid);const next=structuredClone(state),u=lookup(next,user);u.conversations=u.conversations.filter(c=>c.id!==cid);commit(next);}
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
    return structuredClone({version:1,exportedAt:new Date(now()).toISOString(),username:u.username,preferences:u.preferences||{categories:[]},conversations:u.conversations,assistant:u.assistant||{notes:[],tasks:[],receipts:[]},progress:u.progress||[],documents:u.documents||[],cards:u.cards||[],wellness:u.wellness||null,community:{profile:u.social||null,posts:social.posts.filter(p=>p.author===user).map(({id,text,at})=>({id,text,at})),sentMessages:social.messages.filter(m=>m.from===user).map(({id,to,text,at})=>({id,to,text,at}))}});
  }
  function removeAccount(user){userFor(user);const next=structuredClone(state);next.users=next.users.filter(u=>u.id!==user);removeCommunityAccount(next,user);commit(next);}
  const social=community({read:()=>state,write:commit,fail,now});
  const assistant=createAssistant({read:()=>state,write:commit,fail,now});
  const progress=createProgress({read:()=>state,write:commit,fail,now});
  const library=createLibrary({read:()=>state,write:commit,fail,now});
  const learning=createLearning({read:()=>state,write:commit,fail,now});
  const wellness=createWellness({read:()=>state,write:commit,fail,now});
  return {wellness,learning,library,progress,assistant,register,issueInvite,revokeInvite,createRecovery,recover,authenticate,createConversation,list,get,append,renameConversation,remove,removeAccount,changePassword,exportAccount,getPreferences,setPreferences,social,ready:()=>database?database.ready():true,close:()=>database?.close()};
}
