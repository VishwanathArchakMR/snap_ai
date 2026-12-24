import {randomBytes,createHash} from 'node:crypto';
const prefix='snap:pilot-auth:v1:',index=prefix+'active',ttl=28800;
const valid=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
const accountId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
const sessionKey=id=>prefix+'session:'+createHash('sha256').update(id).digest('hex');
const ISSUE=`local now=tonumber(redis.call('TIME')[1])
redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',now)
local old=ARGV[3]
if old~='' then redis.call('DEL',old);redis.call('ZREM',KEYS[1],old) end
if redis.call('ZCARD',KEYS[1])>=10 then return 0 end
if redis.call('SET',KEYS[2],ARGV[1],'EX',ARGV[2],'NX')==false then return 0 end
redis.call('ZADD',KEYS[1],now+tonumber(ARGV[2]),KEYS[2])
return 1`;
const REVOKE_USER=`local keys=redis.call('ZRANGE',KEYS[1],0,-1)
for _,k in ipairs(keys) do
 local v=redis.call('GET',k)
 if not v then redis.call('ZREM',KEYS[1],k)
 else local obj=cjson.decode(v)
 if obj.user~=cjson.null and obj.user.id==ARGV[1] then redis.call('DEL',k);redis.call('ZREM',KEYS[1],k) end
 end
end
return 1`;
const WRITE_GROUPS=new Set(['library','assistant','wellness','learning','progress','community']);
const RATE=`local now=redis.call('TIME')
local ms=tonumber(now[1])*1000+math.floor(tonumber(now[2])/1000)
redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',ms-60000)
if redis.call('ZCARD',KEYS[1])>=30 then return 0 end
redis.call('ZADD',KEYS[1],ms,ARGV[1])
redis.call('PEXPIRE',KEYS[1],60000)
return 1`;
export function pilotAuth(redis){
 return async body=>{
  if(body.action==='write-limit'){
   if(!accountId(body.userId)||!WRITE_GROUPS.has(body.group))throw Error('Invalid write bucket.');
   const k=prefix+'write:'+body.group+':'+body.userId;
   const allowed=await redis.eval(RATE,{keys:[k],arguments:[randomBytes(16).toString('hex')]});return {allowed:allowed===1};
  }
  if(body.action==='issue'){
   const user=body.user;
   if(user!==null&&(!accountId(user?.id)||typeof user.username!=='string'||! /^[a-z0-9][a-z0-9_-]{2,31}$/.test(user.username)||!valid(user.epoch)))throw Error('Invalid session identity.');
   const id=randomBytes(32).toString('hex'),key=sessionKey(id);
   const result=await redis.eval(ISSUE,{keys:[index,key],arguments:[JSON.stringify({user:user?{id:user.id,username:user.username,epoch:user.epoch}:null}),String(ttl),valid(body.previous)?sessionKey(body.previous):'']});
   return result===1?{status:200,id,maxAge:ttl}:{status:429};
  }
  if(body.action==='revoke-user'){if(!accountId(body.userId))throw Error('Invalid account.');await redis.eval(REVOKE_USER,{keys:[index],arguments:[body.userId]});return {revoked:true};}
  if(!valid(body.id))throw Error('Invalid session.');
  const key=sessionKey(body.id);
  if(body.action==='read'){
   const [data,maxAge]=await redis.multi().get(key).ttl(key).exec();
   return data&&maxAge>0?{session:JSON.parse(data),maxAge}:{session:null};
  }
  if(body.action==='revoke'){await redis.multi().del(key).zRem(index,key).exec();return {revoked:true};}
  throw Error('Unknown auth action.');
 };
}
