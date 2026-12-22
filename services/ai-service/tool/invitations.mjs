// Offline operator command: stop all writers before running. Never log invitation codes.
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {createStore} from '../src/accounts.mjs';
import {storageFile} from '../src/repository.mjs';
const [action,username]=process.argv.slice(2),dir=process.env.SNAP_DATA_DIR,storage=process.env.SNAP_STORAGE||'sqlite';
if(!['issue','revoke'].includes(action)||!username||!dir||!['sqlite','sqlite-partitioned'].includes(storage)||!existsSync(join(dir,storageFile(storage)))||!process.env.SNAP_DATA_KEY)throw Error('Usage on stopped encrypted SQLite: invitations.mjs issue|revoke USERNAME');
const db=createStore({dir,storage,key:process.env.SNAP_DATA_KEY});
try{
 if(action==='issue')console.log(JSON.stringify(db.issueInvite(username)));
 else{db.revokeInvite(username);console.log('Invitation revoked.');}
}finally{db.close();}
