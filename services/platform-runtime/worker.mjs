import {pool} from './db.mjs';
import {claim,finish} from './jobs.mjs';
const db=pool();let stopping=false;for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>{stopping=true;});
try{while(!stopping){try{const job=await claim(db);if(job)await finish(db,job);else await new Promise(r=>setTimeout(r,1000));}catch{console.error('Worker operation failed; lease recovery applies.');await new Promise(r=>setTimeout(r,2000));}}}finally{await db.end();}
