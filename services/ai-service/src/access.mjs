import {randomBytes, createHash, timingSafeEqual} from 'node:crypto';
const hash = value => createHash('sha256').update(value).digest();
export function createAccess({passcode, now=Date.now, ttl=8*60*60*1000, hourlyLimit=30,accountHourlyLimit=hourlyLimit}={}) {
  if(typeof passcode!=='string'||passcode.length<24) throw new Error('Local access code must contain at least 24 characters.');
  const expected=hash(passcode), sessions=new Map();
  let failures=[], calls=[];
  const prune=()=>{const t=now();for(const [id,s] of sessions)if(s.expires<=t)sessions.delete(id);failures=failures.filter(x=>x>t-60000);calls=calls.filter(x=>x.at>t-3600000);};
  function issue(user=null) {
    prune();
    if(sessions.size>=10)return {status:429};
    const id=randomBytes(32).toString('hex');
    sessions.set(id,{expires:now()+ttl,history:[],user});
    return {status:200,id,maxAge:Math.floor(ttl/1000)};
  }
  function allowed(){prune();return failures.length<5;}
  function reject(){failures.push(now());}
  function checkCode(code) {
    prune();
    if(failures.length>=5)return {status:429};
    if(typeof code!=='string'||code.length>256||!timingSafeEqual(expected,hash(code))){failures.push(now());return {status:401};}
    return {status:200};
  }
  function login(code){const checked=checkCode(code);return checked.status===200?issue():checked;}
  function session(cookie='') {
    prune();
    const id=cookie.split(';').map(s=>s.trim()).find(s=>s.startsWith('snap_session='))?.slice(13);
    const value=sessions.get(id);
    return value?{id,value}:null;
  }
  function charge(account='guest'){prune();if(calls.length>=hourlyLimit||calls.filter(c=>c.account===account).length>=accountHourlyLimit)return false;calls.push({account,at:now()});return true;}
  function remember(s,result,question){s.history.unshift({id:randomBytes(12).toString('hex'),at:new Date(now()).toISOString(),mode:result.mode,metadata:result.metadata,answer:result.answer?.slice(0,8000)??null,question:question.slice(0,500),notice:result.notice});s.history.length=Math.min(s.history.length,20);}
  return {login,checkCode,issue,allowed,reject,session,charge,remember,logout:id=>sessions.delete(id),logoutUser:user=>{for(const [id,s] of sessions)if(s.user?.id===user)sessions.delete(id);}};
}
