// Offline only. Stop the source writer before running. No plaintext export files.
import {existsSync,readFileSync,realpathSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {openSQLite,SQLITE_FILE,validateState} from '../src/sqlite-store.mjs';
const [sourceArg,targetArg]=process.argv.slice(2);
if(!sourceArg||!targetArg||!process.env.SNAP_DATA_KEY)throw Error('Usage: SNAP_DATA_KEY=<new key> node tool/migrate-encrypted.mjs <stopped source dir> <new target dir>');
const source=realpathSync(sourceArg),target=resolve(targetArg);
if(source===target||existsSync(target))throw Error('Destination must be a new directory.');
let state;
if(existsSync(join(source,SQLITE_FILE))){
 const db=openSQLite(source,{key:process.env.SNAP_SOURCE_DATA_KEY});try{state=db.state;}finally{db.close();}
}else state=validateState(JSON.parse(readFileSync(join(source,'accounts.json'),'utf8')));
mkdirSync(target,{mode:0o700});
const dest=openSQLite(target,{key:process.env.SNAP_DATA_KEY,initialState:state});dest.close();
const check=openSQLite(target,{key:process.env.SNAP_DATA_KEY});try{if(JSON.stringify(check.state)!==JSON.stringify(state))throw Error('Migration verification failed.');}finally{check.close();}
console.log('Encrypted destination verified. Original data remains unchanged.');
