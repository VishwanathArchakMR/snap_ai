import {pool} from '../db.mjs';
import {accountRepository} from '../account-repository.mjs';
import {backupSnapshot,operatorSummary} from '../snapshot-ops.mjs';
const [action,dir]=process.argv.slice(2);
if(!['status','backup'].includes(action))throw Error('Usage: snapshot-ops.mjs status | backup NEW_DIRECTORY');
const db=pool();
try{
 const repo=accountRepository(db,{id:process.env.SNAP_POSTGRES_SNAPSHOT_ID,key:process.env.SNAP_POSTGRES_DATA_KEY});
 const result=action==='backup'?await backupSnapshot(repo,dir,process.env.SNAP_BACKUP_DATA_KEY):await operatorSummary(repo);
 console.log(JSON.stringify(result,null,2));
}finally{await db.end();}
