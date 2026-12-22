import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const root='http://127.0.0.1:8010',operator=process.env.PLATFORM_OPERATOR_TOKEN;
async function call(path,token,body){const res=await fetch(root+path,{headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{method:'POST',body:JSON.stringify(body)}:{})});return {status:res.status,data:await res.json()};}
const a=await call('/operator/workspaces',operator,{});assert.equal(a.status,201);
const b=await call('/operator/workspaces',operator,{});assert.equal(b.status,201);
const token=(await call('/operator/sessions',operator,{workspace:a.data.id})).data.token,other=(await call('/operator/sessions',operator,{workspace:b.data.id})).data.token;
assert.equal((await call('/jobs','invalid')).status,401);
const embedding=Array(1536).fill(0);embedding[0]=1;
const job=await call('/jobs/index',token,{requestKey:'smoke-request-12345678',document:{id:randomUUID(),title:'Synthetic',chunks:[{text:'Reliable transport',embedding}]}});
assert.equal(job.status,202,JSON.stringify(job.data));
let done=false;for(let i=0;i<60;i++){const list=await call('/jobs',token);if(list.data.jobs.some(j=>j.id===job.data.id&&j.status==='done')){done=true;break;}await new Promise(r=>setTimeout(r,500));}assert.ok(done,'worker did not complete index job');
assert.equal((await call('/search',token,{query:'reliable',embedding})).data.results[0].body,'Reliable transport');
assert.equal((await call('/search',other,{query:'reliable',embedding})).data.results.length,0);
assert.equal((await call('/billing/test/checkout',token,{requestKey:'smoke-request-12345678'})).status,503);
assert.match(await (await fetch(root+'/metrics')).text(),/snap_platform_jobs/);
await call('/operator/revoke',operator,{workspace:a.data.id});assert.equal((await call('/jobs',token)).status,401);
await call('/operator/delete',operator,{workspace:a.data.id});await call('/operator/delete',operator,{workspace:b.data.id});
console.log('Private platform HTTP, durable worker, tenant isolation and revocation verified.');
