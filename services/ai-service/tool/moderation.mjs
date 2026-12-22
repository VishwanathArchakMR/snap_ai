// Run only while the application is stopped. Output includes reported content.
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {createStore} from '../src/accounts.mjs';
import {storageFile} from '../src/repository.mjs';
const [command,reportId,decision]=process.argv.slice(2);
if(command!=='queue'&&(command!=='review'||!reportId||!['dismiss','remove'].includes(decision)))throw Error('Usage: moderation.mjs queue | review <report-id> dismiss|remove');
const dir=process.env.SNAP_DATA_DIR,storage=process.env.SNAP_STORAGE||'sqlite';
if(!dir||!storageFile(storage)||!existsSync(join(dir,storageFile(storage))))throw Error('Existing stopped account store required.');
const db=createStore({dir,storage,key:process.env.SNAP_DATA_KEY});
try{
 const result=command==='queue'?db.social.moderationQueue():db.social.moderate(reportId,decision);
 console.log(JSON.stringify(result,null,2));
}finally{db.close();}
