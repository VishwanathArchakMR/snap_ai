import pg from 'pg';
import {readFile} from 'node:fs/promises';
export function pool(env=process.env){
 if(!env.DATABASE_URL)throw Error('DATABASE_URL required.');
 return new pg.Pool({connectionString:env.DATABASE_URL,max:8,connectionTimeoutMillis:5000,statement_timeout:10000});
}
export async function migrate(db){
 const sql=await readFile(new URL('./schema.sql',import.meta.url),'utf8');
 const c=await db.connect();
 try{await c.query('BEGIN');await c.query("SELECT pg_advisory_xact_lock(770031)");await c.query(sql);await c.query('COMMIT');}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
export async function transaction(db,fn){
 const c=await db.connect();try{await c.query('BEGIN');const value=await fn(c);await c.query('COMMIT');return value;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
