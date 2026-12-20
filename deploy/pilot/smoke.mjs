import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const base='http://127.0.0.1:3000/bridge/';
const code=process.env.SNAP_ACCESS_CODE;
if(!code)throw Error('Set test access code.');
const password='container-smoke-password-123';
const compose=(...args)=>execFileSync('docker',['compose','-f','deploy/pilot/compose.yaml',...args],{stdio:['ignore','pipe','inherit'],encoding:'utf8'});
async function wait(){
 for(let i=0;i<60;i++){
  try{if((await fetch(base+'health',{signal:AbortSignal.timeout(2000)})).ok)return;}catch{}
  await new Promise(r=>setTimeout(r,1000));
 }throw Error('Container health check timed out.');
}
const post=async(path,body,cookie='',origin)=>fetch(base+'api/v1/'+path,{method:'POST',headers:{'Content-Type':'application/json',...(cookie?{cookie}:{}),...(origin?{origin}:{})},body:JSON.stringify(body)});
const get=async(path,cookie='')=>fetch(base+'api/v1/'+path,{headers:cookie?{cookie}:{}});
const cookie=r=>r.headers.get('set-cookie').split(';')[0];
await wait();
assert.equal((await fetch('http://127.0.0.1:3000/')).status,200);
assert.equal((await get('community/settings')).status,401);
assert.equal((await post('login',{code},'','https://example.org')).status,403);
assert.equal((await fetch(base+'metrics')).status,404);
const guest=cookie(await post('login',{code}));
assert.equal((await post('account/register',{username:'containeruser',password},guest)).status,201);
const account=cookie(await post('account/login',{username:'containeruser',password},guest));
assert.equal((await post('community/settings',{enabled:true,name:'Container test',bio:''},account)).status,200);
assert.equal((await post('community/post',{text:'persisted container post'},account)).status,200);
assert.equal((await post('preferences',{categories:['technology']},account)).status,200);
assert.equal((await get('community/snapshot',account)).status,200);
const plan=await (await post('assistant/plan',{goal:'Note: Docker persistence proof',mode:'local'},account)).json();
assert.equal((await post('assistant/execute',{id:plan.id,approve:true},account)).status,200);
const tasksPlan=await (await post('assistant/plan',{goal:'Tasks: Container scheduled task'},account)).json();
const taskReceipt=await (await post('assistant/execute',{id:tasksPlan.id,approve:true},account)).json();
const taskId=taskReceipt.results[0].evidence.id;
assert.equal((await post('assistant/schedule-task',{id:taskId,priority:'high',dueDate:'2027-01-02'},account)).status,200);
const goal=await (await post('progress/create',{title:'Read daily',category:'learning'},account)).json();
assert.equal((await post('progress/check-in',{id:goal.goals[0].id,date:goal.today,done:true},account)).status,200);
compose('stop','web','backend');
compose('up','-d','--force-recreate','--wait');
await wait();
assert.equal((await get('preferences',account)).status,401);
const fresh=cookie(await post('account/login',{username:'containeruser',password}));
assert.deepEqual((await (await get('preferences',fresh)).json()).categories,['technology']);
assert.equal((await (await get('community/snapshot',fresh)).json()).posts[0].text,'persisted container post');
const assistant=await (await get('assistant/workspace',fresh)).json();assert.equal(assistant.notes[0].text,'Docker persistence proof');assert.ok(assistant.receipts.some(r=>r.id===plan.id));assert.equal(assistant.tasks[0].dueDate,'2027-01-02');assert.equal(assistant.tasks[0].priority,'high');
const progress=await (await get('progress/goals',fresh)).json();assert.equal(progress.goals[0].title,'Read daily');assert.equal(progress.goals[0].checkinsLast7,1);
const metrics=JSON.parse(compose('exec','-T','backend','node','-e',"fetch('http://127.0.0.1:8002/metrics').then(r=>r.text()).then(console.log)"));
assert.ok(metrics.groups['access:2xx'].count>=1);
console.log('Container startup, isolation, restart, persistence and metrics checks passed.');
