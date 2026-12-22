import {pool,migrate} from './db.mjs';const db=pool();try{await migrate(db);console.log('Platform schema verified.');}finally{await db.end();}
