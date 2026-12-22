import assert from 'node:assert/strict';import http from 'node:http';import {spawn} from 'node:child_process';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';
const code='integration-test-access-123456789',dir=await mkdtemp(join(tmpdir(),'snap-web-'));
const children=[];function start(args,env){const child=spawn(process.execPath,args,{env:{...process.env,...env},stdio:'inherit'});children.push(child);return child;}
async function wait(url){for(let i=0;i<100;i++){try{const r=await fetch(url);if(r.ok)return;}catch{}await new Promise(r=>setTimeout(r,300));}throw Error('Server did not start: '+url);}
try{
 start(['../../services/ai-service/server.mjs'],{PORT:'8002',SNAP_ACCESS_CODE:code,SNAP_DATA_DIR:dir,OPENAI_API_KEY:'',SNAP_VISION_MODEL:''});
 await wait('http://127.0.0.1:8002/health');
 start(['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3000'],{});
 const root='http://127.0.0.1:3000';await wait(root);
 assert.match(await (await fetch(root)).text(),/SNAP/);
 const api=root+'/bridge/api/v1/';const post=(path,body,cookie='',origin=root)=>fetch(api+path,{method:'POST',headers:{'content-type':'application/json',cookie,origin},body:JSON.stringify(body)});
 assert.equal((await post('login',{code},'','https://invalid.example')).status,403);
 assert.equal((await post('recommendations',{query:'wifi router'})).status,401);
 const auth=await post('login',{code});assert.equal(auth.status,200);const cookie=auth.headers.get('set-cookie').split(';')[0];assert.ok(cookie.startsWith('snap_session='));
 const search=await post('recommendations',{query:'wifi router'},cookie);assert.equal(search.status,200);assert.equal((await search.json()).results[0].id,'wifi-troubleshooting');
 assert.equal((await fetch(root+'/bridge/api/v1/unknown',{headers:{cookie}})).status,404);
 const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2uoAAAAASUVORK5CYII=';
 const result=await post('analyze',{image:png,remember:true},cookie);assert.equal(result.status,200);assert.equal((await result.json()).mode,'metadata');
 assert.equal((await post('account/register',{username:'integration',password:'test-password-123456'},cookie)).status,201);
 const login=await post('account/login',{username:'integration',password:'test-password-123456'},cookie);assert.equal(login.status,200);const account=login.headers.get('set-cookie').split(';')[0];
 assert.equal((await post('conversations',{title:'Test chat'},account)).status,201);
 const recovery=await (await post('account/recovery-code',{password:'test-password-123456',confirm:true},account)).json();assert.match(recovery.code,/^[a-f0-9]{64}$/);
 assert.equal((await post('preferences',{categories:['technology']},account)).status,200);
 assert.equal((await post('community/settings',{enabled:true,name:'Integration',bio:''},account)).status,200);
 assert.equal((await post('community/post',{text:'Hello community'},account)).status,200);
 assert.equal((await (await fetch(api+'community/snapshot',{headers:{cookie:account}})).json()).posts[0].text,'Hello community');
 const doc=await (await post('library/add',{title:'Study notes',text:'TCP reliable delivery',save:true},account)).json();assert.ok(doc.id);
 const passages=await (await post('library/search',{query:'TCP reliable'},account)).json();assert.equal(passages.results[0].documentId,doc.id);assert.equal(passages.results[0].text,'TCP reliable delivery');
 const card=await (await post('learning/from-source',{previewId:passages.previewId,ref:passages.results[0].ref,deck:'CN',front:'What is TCP?',save:true},account)).json();assert.equal(card.back,'TCP reliable delivery');
 assert.equal((await post('learning/review',{id:card.id,reviews:card.reviews,rating:'good'},account)).status,200);
 const learningStats=await (await fetch(api+'learning/stats',{headers:{cookie:account}})).json();assert.equal(learningStats.reviews,1);
 const route=await (await post('hub/route',{goal:'Scan a photo'},account)).json();assert.equal(route.destination,'vision');
 const createdGoal=await (await post('progress/create',{title:'Daily reading',category:'learning'},account)).json();
 assert.equal((await post('progress/check-in',{id:createdGoal.goals[0].id,date:createdGoal.today,done:true},account)).status,200);
 const hub=await (await fetch(api+'hub/overview',{headers:{cookie:account}})).json();assert.equal(hub.progress.completedToday,1);
 const wellness=await (await fetch(api+'wellness/journal',{headers:{cookie:account}})).json();
 assert.equal((await post('wellness/save',{date:wellness.today,activityMinutes:30,sleepMinutes:null,mealNote:'Private meal',revision:0,save:true},account)).status,200);
 const journal=await (await fetch(api+'wellness/journal',{headers:{cookie:account}})).json();assert.equal(journal.summary.activityMinutes,30);assert.equal(journal.summary.averageSleepMinutes,null);
 assert.equal((await post('wellness/clear',{confirm:true},account)).status,200);
 const plan=await (await post('assistant/plan',{goal:'Tasks: Web integration task; Review result',mode:'local'},account)).json();
 assert.equal(plan.steps.length,2);
 assert.equal((await post('assistant/execute',{id:plan.id,approve:false},account)).status,400);
 assert.equal((await post('assistant/execute',{id:plan.id,approve:true},account)).status,200);
 const workspace=await (await fetch(api+'assistant/workspace',{headers:{cookie:account}})).json();assert.equal(workspace.tasks.length,2);
 const task=workspace.tasks[0];
 assert.equal((await post('assistant/edit-task',{id:task.id,text:'Updated task'},account)).status,200);
 assert.equal((await post('assistant/schedule-task',{id:task.id,priority:'high',dueDate:'2027-01-02'},account)).status,200);
 assert.equal((await post('assistant/bulk-complete',{ids:workspace.tasks.map(t=>t.id),done:true},account)).status,200);
 const updated=await (await fetch(api+'assistant/workspace',{headers:{cookie:account}})).json();assert.equal(updated.tasks[0].text,'Updated task');assert.equal(updated.tasks[0].dueDate,'2027-01-02');assert.ok(updated.tasks.every(t=>t.done));
 const calcPlan=await (await post('assistant/plan',{goal:'Calculate: (25+15)*2'},account)).json();
 const calculated=await (await post('assistant/execute',{id:calcPlan.id,approve:true},account)).json();assert.equal(calculated.results[0].evidence.result,80);
 const evidence=await (await post('analyze',{image:png,engine:'metadata',question:'Web evidence'},account)).json();
 const visual=await (await post('conversations/from-analysis',{evidenceId:evidence.evidenceId,title:'Visual chat',save:true},account)).json();assert.equal(visual.evidence.question,'Web evidence');
 assert.equal((await (await post('conversations/'+visual.id+'/rename',{title:'Renamed visual chat'},account)).json()).title,'Renamed visual chat');
 assert.equal((await post('conversations/'+visual.id+'/message',{message:'Inspect',image:png,consent:false},account)).status,400);
 assert.equal((await post('logout',{},account)).status,200);
 assert.equal((await fetch(api+'history',{headers:{cookie:account}})).status,401);
 console.log('Next.js proxy integration passed');

 // Simulate the trusted TLS gateway at the HTTP upstream. This verifies
 // exact host/origin policy and cookies, not certificate issuance or TLS itself.
 const secureRoot='http://127.0.0.1:3001',httpsOrigin='https://beta.example.invalid';
 start(['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3001'],{SNAP_WEB_HTTPS_ORIGIN:httpsOrigin});
 await wait(secureRoot+'/bridge/health');
 // Use node:http rather than fetch, which can normalize forbidden Host headers.
 const upstream=(path,body,origin,host='beta.example.invalid',cookie='')=>new Promise((resolve,reject)=>{
  const data=JSON.stringify(body);
  const req=http.request(secureRoot+'/bridge/api/v1/'+path,{method:'POST',headers:{Host:host,'Content-Type':'application/json','Content-Length':Buffer.byteLength(data),'X-Forwarded-Host':host,'X-Forwarded-Proto':'https',...(origin?{Origin:origin}:{}),...(cookie?{Cookie:cookie}:{})}},res=>{
   const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>resolve({status:res.statusCode,headers:new Headers(res.headers),body:Buffer.concat(chunks).toString('utf8')}));
  });req.on('error',reject);req.setTimeout(10000,()=>req.destroy(Error('Gateway test timeout')));req.end(data);
 });
 const gateway=(origin,host='beta.example.invalid')=>upstream('login',{code},origin,host);
 assert.equal((await gateway('https://evil.example')).status,403);
 assert.equal((await gateway(undefined)).status,403);
 assert.equal((await gateway(httpsOrigin,'evil.example')).status,403);
 assert.equal((await gateway(httpsOrigin,'127.0.0.1:3001')).status,403);
 const secureLogin=await gateway(httpsOrigin);assert.equal(secureLogin.status,200,secureLogin.body);
 assert.match(secureLogin.headers.get('set-cookie'),/; Secure(?:;|$)/i);
 assert.match(secureLogin.headers.get('set-cookie'),/HttpOnly/i);
 const secureCookie=secureLogin.headers.get('set-cookie').split(';')[0];
 const secureLogout=await upstream('logout',{},httpsOrigin,'beta.example.invalid',secureCookie);
 assert.equal(secureLogout.status,200);assert.match(secureLogout.headers.get('set-cookie'),/; Secure(?:;|$)/i);
}finally{await Promise.all(children.map(c=>new Promise(resolve=>{if(c.exitCode!==null||c.signalCode!==null)return resolve();c.once('exit',resolve);c.kill();})));await rm(dir,{recursive:true,force:true});}
