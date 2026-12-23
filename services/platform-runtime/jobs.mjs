import {randomUUID,createHash} from 'node:crypto';
import {transaction} from './db.mjs';
export const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
export function vector(value){
 if(!Array.isArray(value)||value.length!==1536||value.some(v=>typeof v!=='number'||!Number.isFinite(v)||Math.abs(v)>1e6)||!value.some(v=>v!==0))throw Error('Invalid 1536-dimensional embedding.');
 return '['+value.join(',')+']';
}
export function document(body){
 if(!uuid(body?.id)||typeof body.title!=='string'||!body.title.trim()||body.title.length>100||!Array.isArray(body.chunks)||body.chunks.length<1||body.chunks.length>32)throw Error('Invalid document.');
 return {id:body.id,title:body.title.trim(),chunks:body.chunks.map(c=>{if(typeof c?.text!=='string'||!c.text.trim()||c.text.length>2000)throw Error('Invalid chunk.');vector(c.embedding);return {text:c.text,embedding:c.embedding};})};
}
export async function enqueue(db,workspace,key,body){
 if(!uuid(workspace)||typeof key!=='string'||! /^[a-zA-Z0-9_-]{16,64}$/.test(key))throw Error('Invalid request.');
 const payload=document(body),fingerprint=createHash('sha256').update(JSON.stringify(payload)).digest('hex');
 return transaction(db,async c=>{
  // Serialize enqueue for this workspace to make limits and deduplication atomic.
  if(!(await c.query('SELECT id FROM workspaces WHERE id=$1 FOR UPDATE',[workspace])).rowCount)throw Error('Unknown workspace.');
  const old=(await c.query('SELECT id,status,fingerprint FROM jobs WHERE workspace_id=$1 AND request_key=$2',[workspace,key])).rows[0];
  if(old){if(old.fingerprint!==fingerprint)throw Error('Request key conflict.');return {id:old.id,status:old.status};}
  const count=(await c.query("SELECT count(*)::int n FROM jobs WHERE workspace_id=$1",[workspace])).rows[0].n;
  if(count>=100)throw Error('Workspace job limit reached.');
  if((await c.query("SELECT 1 FROM documents WHERE workspace_id=$1 AND id=$2::uuid UNION ALL SELECT 1 FROM jobs WHERE workspace_id=$1 AND status IN ('queued','running') AND payload->>'id'=($2::uuid)::text LIMIT 1",[workspace,payload.id])).rowCount)throw Error('Document ID already indexed or pending.');
  const id=randomUUID();await c.query("INSERT INTO jobs(id,workspace_id,request_key,fingerprint,kind,payload) VALUES($1,$2,$3,$4,'index-document',$5)",[id,workspace,key,fingerprint,JSON.stringify(payload)]);return {id,status:'queued'};
 });
}
export async function claim(db){
 // Expired claims are safe to retry because only a local transactional index update
 // is performed. No paid provider call is ever executed by this worker.
 const lease=randomUUID();
 const row=(await db.query(`WITH candidate AS (
 SELECT id FROM jobs WHERE (status='queued' OR (status='running' AND lease_until<now())) AND attempts<3
 ORDER BY created_at,id FOR UPDATE SKIP LOCKED LIMIT 1
 ) UPDATE jobs j SET status='running',attempts=attempts+1,lease=$1,lease_until=now()+interval '60 seconds'
 FROM candidate WHERE j.id=candidate.id RETURNING j.*`,[lease])).rows[0];
 await db.query("UPDATE jobs SET status='failed',payload='{}',lease=NULL,lease_until=NULL,finished_at=now() WHERE status='running' AND lease_until<now() AND attempts>=3");
 return row??null;
}
export async function finish(db,job){
 return transaction(db,async c=>{
  const row=(await c.query("SELECT * FROM jobs WHERE id=$1 AND lease=$2 AND status='running' AND lease_until>now() FOR UPDATE",[job.id,job.lease])).rows[0];
  if(!row)return false;
  const body=document(row.payload);
  await c.query('INSERT INTO documents(workspace_id,id,title) VALUES($1,$2,$3) ON CONFLICT(workspace_id,id) DO UPDATE SET title=excluded.title',[row.workspace_id,body.id,body.title]);
  await c.query('DELETE FROM chunks WHERE workspace_id=$1 AND document_id=$2',[row.workspace_id,body.id]);
  for(const [i,chunk] of body.chunks.entries())await c.query('INSERT INTO chunks(workspace_id,document_id,ordinal,body,embedding) VALUES($1,$2,$3,$4,$5::vector)',[row.workspace_id,body.id,i,chunk.text,vector(chunk.embedding)]);
  await c.query("UPDATE jobs SET status='done',payload='{}',lease=NULL,lease_until=NULL,finished_at=now() WHERE id=$1",[row.id]);return true;
 });
}
export async function cancel(db,workspace,id){
 return (await db.query("UPDATE jobs SET status='cancelled',payload='{}',lease=NULL,lease_until=NULL,finished_at=now() WHERE workspace_id=$1 AND id=$2 AND status IN ('queued','running')",[workspace,id])).rowCount===1;
}
export async function search(db,workspace,query,embedding){
 if(!uuid(workspace)||typeof query!=='string'||!query.trim()||query.length>500)throw Error('Invalid query.');
 const result=await db.query(`WITH candidates AS (
 SELECT document_id,ordinal,body,ts_rank_cd(lexical,plainto_tsquery('simple',$2)) lexical_score,
 1-(embedding <=> $3::vector) semantic_score FROM chunks WHERE workspace_id=$1
 ), ranked AS (
 SELECT *, row_number() OVER(ORDER BY lexical_score DESC,document_id,ordinal) lr,
 row_number() OVER(ORDER BY semantic_score DESC,document_id,ordinal) sr FROM candidates
 ) SELECT document_id,ordinal,body,lexical_score,semantic_score,
 (CASE WHEN lexical_score>0 THEN 1.0/(60+lr) ELSE 0 END)+(CASE WHEN semantic_score>=0.25 THEN 1.0/(60+sr) ELSE 0 END) score
 FROM ranked WHERE lexical_score>0 OR semantic_score>=0.25 ORDER BY score DESC,document_id,ordinal LIMIT 5`,[workspace,query,vector(embedding)]);
 return result.rows;
}

export async function rankTransient(db,body){
 if(!Array.isArray(body?.vectors)||body.vectors.length<1||body.vectors.length>15||!Array.isArray(body.lexicalRanks)||body.lexicalRanks.length!==body.vectors.length||body.lexicalRanks.some(n=>n!==null&&(!Number.isInteger(n)||n<1||n>5)))throw Error('Invalid transient rank request.');
 const query=vector(body.query),vectors=body.vectors.map(vector);
 const rows=(await db.query(`WITH candidates AS (
 SELECT ordinality::int-1 AS idx,1-(value::vector <=> $1::vector) similarity,($3::int[])[ordinality::int] lexical_rank
 FROM unnest($2::text[]) WITH ORDINALITY AS t(value,ordinality)
 ), ranked AS (SELECT *,row_number() OVER(ORDER BY similarity DESC,idx) semantic_rank FROM candidates)
 SELECT idx FROM ranked WHERE similarity>=0.25 OR lexical_rank IS NOT NULL
 ORDER BY (CASE WHEN similarity>=0.25 THEN 1.0/(60+semantic_rank) ELSE 0 END)+(CASE WHEN lexical_rank IS NOT NULL THEN 1.0/(60+lexical_rank) ELSE 0 END) DESC,idx LIMIT 5`,[query,vectors,body.lexicalRanks])).rows;
 return {indices:rows.map(r=>r.idx)};
}
