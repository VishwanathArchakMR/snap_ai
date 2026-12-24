import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {openPartitioned,readPartitioned,PARTITION_FILE} from '../ai-service/src/partitioned-store.mjs';
// Read a consistent PostgreSQL snapshot; never mutate the source or overwrite a destination.
export async function backupSnapshot(repo,dir,key){
 if(!/^[a-f0-9]{64}$/i.test(key||'')||!dir||existsSync(dir))throw Error('A new backup directory and dedicated 32-byte hex backup key are required.');
 const {state,revision}=await repo.load();
 mkdirSync(dir,{mode:0o700});
 openPartitioned(dir,{key,initialState:state}).close();
 if(!isDeepStrictEqual(readPartitioned(dir,key),state))throw Error('Backup reconciliation failed; do not use this directory.');
 const receipt={format:'sqlite-partitioned',revision,sha256:createHash('sha256').update(readFileSync(join(dir,PARTITION_FILE))).digest('hex'),verifiedAt:new Date().toISOString()};
 writeFileSync(join(dir,'verified.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600,flag:'wx'});
 return receipt;
}
export async function operatorSummary(repo){
 const {state,revision}=await repo.load();
 const count=fn=>state.users.reduce((n,u)=>n+fn(u),0);
 return {revision,accounts:state.users.length,conversations:count(u=>u.conversations?.length||0),documents:count(u=>u.documents?.length||0),cards:count(u=>u.cards?.length||0),tasks:count(u=>u.assistant?.tasks?.length||0),pendingInvitations:state.invites?.filter(x=>x.expires>Date.now()).length||0,usageMonths:Object.keys(state.providerUsageMonths||{}).length};
}
