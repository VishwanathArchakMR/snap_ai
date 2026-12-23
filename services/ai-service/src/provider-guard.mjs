import {ProviderError} from './providers.mjs';
const names=['openai','gemini','claude'];
const validLimit=v=>typeof v==='string'&&/^[1-9][0-9]{0,11}$/.test(v);
export function costLimits(env){
 const parse=name=>{const v=env[name];if(v===undefined||v==='')return null;if(!validLimit(v))throw Error(name+' must be positive integer micro-USD.');return Number(v);};
 return {global:parse('SNAP_MONTHLY_BUDGET_MICRO_USD'),account:parse('SNAP_ACCOUNT_BUDGET_MICRO_USD')};
}
export function checkUsageBudget(snapshot,limit,price){
 if(limit===null)return;
 if(!price)throw new ProviderError(503,'Configured cost budget requires a price for the selected model.');
 const rows=Object.values(snapshot.providers);
 if(rows.some(r=>r.unknownUsage||r.unpriced))throw new ProviderError(503,'Cost accounting incomplete. Operator review required.');
 if(rows.reduce((sum,r)=>sum+r.estimatedMicroUsd,0)>=limit)throw new ProviderError(429,'Monthly estimated usage budget reached.');
}
export function createProviderGuard({now=Date.now,threshold=3,cooldown=60000}={}){
 const states=Object.fromEntries(names.map(n=>[n,{failures:0,openUntil:0,probe:false,successes:0,errors:0,latencyMs:null}]));
 function begin(provider){
  const s=states[provider],start=now();
  if(s.openUntil>start||s.probe)throw new ProviderError(503,'Selected AI provider temporarily unavailable; no fallback attempted.');
  if(s.openUntil)s.probe=true;
  let done=false;
  return (result)=>{
   if(done)return;done=true;s.probe=false;
   if(result==='success'){s.successes++;s.failures=0;s.openUntil=0;const elapsed=Math.max(0,now()-start);s.latencyMs=s.latencyMs===null?elapsed:Math.round(.8*s.latencyMs+.2*elapsed);}
   else if(result==='transient'){s.errors++;s.failures++;if(s.failures>=threshold||s.openUntil)s.openUntil=now()+cooldown;}
   else if(s.openUntil)s.openUntil=now()+cooldown;
  };
 }
 return {begin,snapshot:()=>Object.fromEntries(names.map(n=>{const {failures,openUntil,probe,successes,errors,latencyMs}=states[n];return [n,{failures,available:openUntil<=now()&&!probe,successes,errors,latencyMs}];}))};
}
