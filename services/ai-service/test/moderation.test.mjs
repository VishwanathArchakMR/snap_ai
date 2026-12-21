import test from 'node:test';import assert from 'node:assert/strict';
import {createStore} from '../src/accounts.mjs';import {createServer} from '../server.mjs';
test('operator reviews reported content only and removes content for all members',()=>{
 const s=createStore(),p='test-password-123456',a=s.register('alice',p).id,b=s.register('bobby',p).id,c=s.register('carol',p).id;
 for(const [u,name] of [[a,'Alice'],[b,'Bob'],[c,'Carol']])s.social.update(u,{enabled:true,name,bio:''});
 s.social.perform(a,'post',{text:'reported post'});s.social.perform(a,'post',{text:'unreported post'});
 const item=s.social.snapshot(b).posts.find(p=>p.text==='reported post');
 s.social.perform(b,'report',{kind:'post',target:item.id,reason:'spam'});
 assert.equal(s.social.snapshot(b).posts.length,1);assert.equal(s.social.snapshot(c).posts.length,2);
 const queue=s.social.moderationQueue();assert.equal(queue.length,1);assert.equal(queue[0].text,'reported post');
 s.social.moderate(queue[0].id,'remove');assert.equal(s.social.moderationQueue().length,0);assert.equal(s.social.snapshot(c).posts.length,1);
 assert.throws(()=>s.social.moderate(queue[0].id,'dismiss'),e=>e.status===404);
});
test('operator switches reject disabled APIs, without exposing moderation to users',async t=>{
 const code='operator-test-access-123456789',password='test-password-123456';
 const s=createServer({passcode:code,env:{SNAP_DISABLE_COMMUNITY:'1',SNAP_DISABLE_WELLNESS:'1'}});await new Promise(r=>s.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>s.close(r)));
 const base='http://127.0.0.1:'+s.address().port+'/api/v1/',post=(path,body,cookie='')=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(body)}),cookie=r=>r.headers.get('set-cookie').split(';')[0];
 const g=cookie(await post('login',{code}));await post('account/register',{username:'alice',password},g);
 const u=cookie(await post('account/login',{username:'alice',password}));
 for(const path of ['community/settings','wellness/journal'])assert.equal((await fetch(base+path,{headers:{cookie:u}})).status,503);
});
