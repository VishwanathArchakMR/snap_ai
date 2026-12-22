// Fixed named buckets, scoped to account rather than login session.
const groups=new Set(['wellness','learning','library','progress','assistant','community']);
export function createWriteLimits({now=Date.now,limit=30,windowMs=60000}={}){
 const buckets=new Map();
 return {allow(group,principal){
  if(!groups.has(group)||typeof principal!=='string'||!principal)throw Error('Invalid rate-limit bucket.');
  const time=now(),cutoff=time-windowMs;
  for(const [key,values] of buckets){const keep=values.filter(t=>t>cutoff);if(keep.length)buckets.set(key,keep);else buckets.delete(key);}
  const key=group+':'+principal,values=buckets.get(key)||[];
  if(values.length>=limit)return false;
  values.push(time);buckets.set(key,values);return true;
 }};
}
