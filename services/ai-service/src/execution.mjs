import {RequestError} from './http/request.mjs';
import {workKinds as kinds} from './execution-ledger.mjs';
export function executionLimit(env){
 const v=env.SNAP_WORK_CONCURRENCY??'1';
 if(!/^[1-4]$/.test(v))throw Error('SNAP_WORK_CONCURRENCY must be 1–4.');
 return Number(v);
}
// No waiting queue, no retries or fallback. One expensive operation per account
// (all guest sessions share a principal); a bounded number across accounts.
export function createExecution({limit=1,charge,ledger}){
 if(!Number.isInteger(limit)||limit<1||limit>4)throw Error('Invalid execution capacity.');
 let ledgerFault=false;
 const active=new Map(),stats=Object.fromEntries(kinds.map(k=>[k,{started:0,finished:0,rejected:0}]));
 return {
  get busy(){return active.size>0;},
  busyFor(principal){return active.has(principal);},
  acquire(principal,kind){
   if(!kinds.includes(kind))throw Error('Unknown work class.');
   const counter=stats[kind];
   if(ledgerFault){counter.rejected++;throw new RequestError(503,'Execution ledger unavailable. Restart and verify storage.');}
   if(active.has(principal)||active.size>=limit){counter.rejected++;throw new RequestError(429,'An analysis is already running. Try again.');}
   let admission;
   try{admission=ledger?ledger.admit(principal,kind):charge(principal);}catch(error){if(ledger)ledgerFault=true;throw error;}
   if(!admission){counter.rejected++;throw new RequestError(429,'Hourly analysis limit reached.');}
   const lease=Symbol(kind);active.set(principal,lease);counter.started++;
   let released=false;
   return ()=>{if(released)return;released=true;try{if(ledger&&ledger.settle(admission)===false)throw Error('Execution admission record missing.');}catch(error){ledgerFault=true;throw error;}finally{if(active.get(principal)===lease)active.delete(principal);counter.finished++;}};
  },
  snapshot(){return {capacity:limit,active:active.size,available:!ledgerFault,classes:structuredClone(stats)};}
 };
}
