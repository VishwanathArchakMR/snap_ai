const providers=['openai','gemini','claude'];
const fields=['responses','unknownUsage','inputTokens','outputTokens','estimatedMicroUsd','unpriced'];
const blank=()=>Object.fromEntries(fields.map(k=>[k,0]));
export function createProviderLedger({read,write,now=Date.now}){
 const period=()=>new Date(now()).toISOString().slice(0,7);
 function add(months,month,provider,delta){
  const row=(months[month]??={})[provider]??=blank();
  for(const field of fields){const total=row[field]+delta[field];if(!Number.isSafeInteger(total))throw Error('Provider usage counter overflow.');row[field]=total;}
  for(const key of Object.keys(months).sort().reverse().slice(12))delete months[key];
 }
 function record(provider,delta,principal){
  if(!providers.includes(provider)||fields.some(k=>!Number.isSafeInteger(delta[k])||delta[k]<0))throw Error('Invalid provider usage record.');
  const month=period(),next=structuredClone(read());
  next.providerUsageMonths=next.providerUsageMonths||{};
  const months=next.providerUsageMonths;
  add(months,month,provider,delta);
  const account=next.users.find(u=>u.id===principal);
  if(account){account.providerUsageMonths??={};add(account.providerUsageMonths,month,provider,delta);}
  write(next);
 }
 function snapshot(principal){
  const state=read(),month=period(),data=(principal===undefined?state.providerUsageMonths:state.users.find(u=>u.id===principal)?.providerUsageMonths)?.[month]||{};
  return {month,providers:Object.fromEntries(providers.map(p=>[p,structuredClone(data[p]||blank())])),notice:'Provider-reported tokens and configured estimates; not reconciled invoices.'};
 }
 return {record,snapshot};
}
