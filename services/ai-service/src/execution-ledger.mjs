import {randomBytes} from 'node:crypto';
export const workKinds=Object.freeze(['vision','chat','planner','document','grounded-answer','semantic-search']);
const HOUR=3600000;
// Only operational metadata: no prompts, images, answers, provider credentials,
// session tokens, conversation identifiers or request bodies.
const records=state=>state.executionLedger||[];
const inWindow=(entry,time)=>entry.startedAt>time-HOUR;
function prune(entries,time){return entries.filter(e=>e.status==='running'||inWindow(e,time));}
// Preserve the anonymous global admission count after account deletion.
export function forgetExecutionAccount(state,id){
 if(state.executionLedger)for(const row of state.executionLedger)if(row.principal===id)row.principal=null;
}
export function createExecutionLedger({read,write,now=Date.now}){
 function mutate(fn){
  const next=structuredClone(read()),time=now();
  const previousLength=records(next).length;
  next.executionLedger=prune(records(next),time);
  const result=fn(next.executionLedger,time);
  next.executionLedger=prune(next.executionLedger,time);
  if(result.changed||next.executionLedger.length!==previousLength)write(next);
  return result.value;
 }
 function admit(principal,kind,{globalLimit,accountLimit}){
  if(!workKinds.includes(kind)||typeof principal!=='string'||!principal||!Number.isSafeInteger(globalLimit)||globalLimit<1||globalLimit>1000||!Number.isSafeInteger(accountLimit)||accountLimit<1||accountLimit>globalLimit)throw Error('Invalid execution admission.');
  return mutate((rows,time)=>{
   const recent=rows.filter(e=>inWindow(e,time));
   if(recent.length>=globalLimit||recent.filter(e=>e.principal===principal).length>=accountLimit)return {changed:false,value:null};
   const id=randomBytes(16).toString('hex');
   rows.push({id,principal,kind,startedAt:time,status:'running'});
   return {changed:true,value:id};
  });
 }
 function settle(id){
  return mutate((rows,time)=>{
   const row=rows.find(e=>e.id===id);
   if(!row||row.status!=='running')return {changed:false,value:false};
   row.status='settled';row.endedAt=time;return {changed:true,value:true};
  });
 }
 // Only on exclusive writer startup. Never re-execute any previous work.
 function recover(){
  return mutate((rows,time)=>{
   let interrupted=0;
   for(const row of rows)if(row.status==='running'){row.status='interrupted';row.endedAt=time;interrupted++;}
   return {changed:interrupted>0,value:interrupted};
  });
 }
 function recent(principal){
  return records(read()).filter(e=>e.principal===principal&&inWindow(e,now())).map(({id,kind,startedAt,endedAt,status})=>({id,kind,startedAt,endedAt:endedAt??null,status})).reverse();
 }
 function snapshot(){
  const rows=records(read()).filter(e=>inWindow(e,now())||e.status==='running');
  return {windowMinutes:60,admitted:rows.filter(e=>inWindow(e,now())).length,running:rows.filter(e=>e.status==='running').length,settled:rows.filter(e=>e.status==='settled').length,interrupted:rows.filter(e=>e.status==='interrupted').length};
 }
 return {admit,settle,recover,recent,snapshot};
}
