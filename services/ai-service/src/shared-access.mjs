import {RequestError} from './http/request.mjs';
const endpoints={host:'http://127.0.0.1:8010/internal/pilot-auth','private-compose':'http://snap-platform-ranker:8010/internal/pilot-auth'};
const tokenOf=cookie=>typeof cookie==='string'?cookie.split(';').map(x=>x.trim()).find(x=>x.startsWith('snap_session='))?.slice(13):null;
const valid=token=>typeof token==='string'&&/^[a-f0-9]{64}$/.test(token);
export function sharedAccess(local,accounts,env,{fetchImpl=fetch,now=Date.now}={}){
 const credential=env.SNAP_SHARED_AUTH_TOKEN,transport=env.SNAP_PLATFORM_AUTH_TRANSPORT||'host';
 if(!credential)return {...local,validate:async cookie=>local.session(cookie),issueWithSession:async(user,cookie)=>{const old=local.session(cookie);if(old)local.logout(old.id);return local.issue(user);},loginWithSession:async(code,cookie)=>{const out=local.login(code);if(out.status===200){const old=local.session(cookie);if(old)local.logout(old.id);}return out;},logoutCookie:async cookie=>{const old=local.session(cookie);if(old)local.logout(old.id);}};
 if(typeof credential!=='string'||credential.length<32||!Object.hasOwn(endpoints,transport))throw Error('Invalid shared authentication configuration.');
 const ephemeral=new Map();
 async function remote(body){
  try{
   const res=await fetchImpl(endpoints[transport],{method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),headers:{Authorization:'Bearer '+credential,'Content-Type':'application/json'},body:JSON.stringify(body)});
   if(res.status===429)return {status:429};if(!res.ok)throw Error();
   return await res.json();
  }catch{throw new RequestError(503,'Shared authentication unavailable. No local fallback.');}
 }
 function cache(id,user,maxAge){
  for(const [token,s] of ephemeral)if(s.expires<=now())ephemeral.delete(token);
  if(!ephemeral.has(id)){
   if(ephemeral.size>=10)ephemeral.delete(ephemeral.keys().next().value);
   ephemeral.set(id,{user,history:[],expires:now()+maxAge*1000});
  }
  return ephemeral.get(id);
 }
 async function issueWithSession(user,cookie){
  const identity=user?accounts.sessionIdentity(user.id):null;
  if(user&&!identity)throw new RequestError(401,'Account unavailable.');
  const previous=tokenOf(cookie),out=await remote({action:'issue',user:identity,previous:valid(previous)?previous:null});
  if(out.status===429)return out;
  if(!valid(out.id)||out.status!==200||!Number.isInteger(out.maxAge)||out.maxAge<1||out.maxAge>28800)throw new RequestError(503,'Invalid shared authentication response.');
  if(previous)ephemeral.delete(previous);
  cache(out.id,user,out.maxAge);return out;
 }
 async function validate(cookie){
  const id=tokenOf(cookie);if(!valid(id))return null;
  const out=await remote({action:'read',id});
  if(out.session===null){ephemeral.delete(id);return null;}
  if(!out.session||!Number.isInteger(out.maxAge)||out.maxAge<1||out.maxAge>28800)throw new RequestError(503,'Invalid shared authentication response.');
  const remoteUser=out.session.user;
  let user=null;
  if(remoteUser){
   const current=accounts.sessionIdentity(remoteUser.id);
   if(!current||current.epoch!==remoteUser.epoch||current.username!==remoteUser.username){ephemeral.delete(id);return null;}
   user={id:current.id,username:current.username};
  }
  return {id,value:cache(id,user,out.maxAge)};
 }
 async function logout(id){if(valid(id)){await remote({action:'revoke',id});ephemeral.delete(id);}}
 async function logoutUser(id){await remote({action:'revoke-user',userId:id});for(const [token,s] of ephemeral)if(s.user?.id===id)ephemeral.delete(token);}
 async function allowWrite(group,userId,cookie){const out=await remote({action:'write-limit',group,userId});if(typeof out.allowed!=='boolean')throw new RequestError(503,'Shared write limit unavailable.');const current=await validate(cookie);if(current?.value.user?.id!==userId)throw new RequestError(401,'Session expired.');return out.allowed;}
 return {...local,validate,allowWrite,issueWithSession,loginWithSession:async(code,cookie)=>{const checked=local.checkCode(code);return checked.status===200?issueWithSession(null,cookie):checked;},logout,logoutUser,logoutCookie:async cookie=>logout(tokenOf(cookie))};
}
