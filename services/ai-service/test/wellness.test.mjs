import test from 'node:test';import assert from 'node:assert/strict';
import {createStore} from '../src/accounts.mjs';import {createServer} from '../server.mjs';import {routeIntent} from '../src/hub.mjs';
const password='test-password-123456',date='2026-12-21',entry={date,activityMinutes:25,sleepMinutes:null,mealNote:'Lunch notes',revision:0,save:true};
test('private journal distinguishes missing values, validates dates and guards stale edits',()=>{
 const s=createStore({now:()=>Date.parse(date+'T12:00:00Z')}),u=s.register('alice',password).id,v=s.register('bobby',password).id,w=s.wellness;
 assert.equal(w.snapshot(u).summary.averageSleepMinutes,null);
 for(const b of [{...entry,date:'2026-11-31'},{...entry,date:'2026-12-22'},{...entry,sleepMinutes:-1},{...entry,save:false}])assert.throws(()=>w.change(u,'save',b),e=>e.status===400);
 w.change(u,'goal',{activityGoal:20});const saved=w.change(u,'save',entry);
 assert.equal(saved.summary.activityMinutes,25);assert.equal(saved.summary.goalDays,1);assert.equal(saved.summary.averageSleepMinutes,null);assert.equal(w.snapshot(v).days.length,0);
 assert.throws(()=>w.change(u,'save',entry),e=>e.status===409);
 w.change(u,'save',{...entry,revision:1,sleepMinutes:420});assert.equal(w.snapshot(u).summary.averageSleepMinutes,420);
 assert.equal(w.change(u,'delete',{date,revision:2}).days.length,0);
 w.change(u,'save',entry);assert.throws(()=>w.change(u,'clear',{}),e=>e.status===400);assert.equal(w.change(u,'clear',{confirm:true}).activityGoal,null);
 assert.equal(routeIntent({goal:'log sleep'},{},()=>{}).destination,'wellness');
});
test('journal endpoints reject guests, never call a provider and do not enter the home overview',async t=>{
 const code='wellness-test-access-123456789',s=createServer({passcode:code,env:{},fetchImpl:()=>assert.fail('Unexpected provider')});
 await new Promise(r=>s.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>s.close(r)));
 const base='http://127.0.0.1:'+s.address().port+'/api/v1/';
 const post=(path,body,cookie='')=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(body)});
 const get=(path,cookie='')=>fetch(base+path,{headers:{cookie}});
 const cookie=r=>r.headers.get('set-cookie').split(';')[0];
 const guest=cookie(await post('login',{code}));assert.equal((await get('wellness/journal',guest)).status,403);
 await post('account/register',{username:'alice',password},guest);const u=cookie(await post('account/login',{username:'alice',password}));
 const initial=await (await get('wellness/journal',u)).json();assert.equal(initial.days.length,0);
 const saved=await post('wellness/save',{...entry,date:initial.today,mealNote:'private meal note'},u);assert.equal(saved.status,200);
 const overview=await (await get('hub/overview',u)).json();assert.ok(!JSON.stringify(overview).includes('private meal note'));
 assert.equal((await post('wellness/clear',{confirm:true},u)).status,200);
});
