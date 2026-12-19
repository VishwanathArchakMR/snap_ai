import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createStore} from '../src/accounts.mjs';
import {createServer} from '../server.mjs';
const password='migration-password-123456';
test('SQLite imports legacy JSON, persists changes and rejects stale writers',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'snap-sqlite-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const old=createStore({dir});const u=old.register('alice',password);const v=old.register('bob',password);
 const c=old.createConversation(u.id,'Legacy conversation');old.append(u.id,c.id,'hello','world');
 old.social.update(u.id,{enabled:true,name:'Alice',bio:''});old.social.update(v.id,{enabled:true,name:'Bob',bio:''});old.social.perform(u.id,'message',{target:v.id,text:'legacy direct message'});
 const legacy=await readFile(join(dir,'accounts.json'),'utf8');
 let db=createStore({dir,storage:'sqlite'});
 assert.equal(db.authenticate('alice',password).id,u.id);assert.equal(db.get(u.id,c.id).messages.length,2);assert.equal(db.social.snapshot(v.id).messages[0].text,'legacy direct message');
 const stale=createStore({dir,storage:'sqlite'});
 try{
  db.setPreferences(u.id,{categories:['technology']});
  assert.equal(stale.ready(),false);assert.throws(()=>stale.register('charlie',password),/Concurrent/);
 }finally{stale.close();db.close();}
 assert.equal(await readFile(join(dir,'accounts.json'),'utf8'),legacy);
 assert.throws(()=>createStore({dir}),/SQLite store exists/);
 db=createStore({dir,storage:'sqlite'});
 try{assert.deepEqual(db.getPreferences(u.id),{categories:['technology']});db.removeAccount(u.id);assert.equal(db.social.snapshot(v.id).messages.length,0);}finally{db.close();}
});
test('health and metrics contain no user data or credentials',async t=>{
 const logs=[],passcode='private-test-code-123456789012';
 const s=createServer({env:{},passcode,log:true,logWrite:l=>logs.push(l)});
 await new Promise(r=>s.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>s.close(r)));
 const base='http://127.0.0.1:'+s.address().port;
 assert.equal((await fetch(base+'/ready')).status,200);
 const login=await fetch(base+'/api/v1/login?secret=never-log-this',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:passcode})});
 assert.equal(login.status,200);assert.match(login.headers.get('x-request-id'),/^[a-f0-9]{24}$/);await login.json();
 const cookie=login.headers.get('set-cookie').split(';')[0];
 await (await fetch(base+'/api/v1/history',{headers:{cookie}})).json();
 const metrics=await (await fetch(base+'/metrics')).json();assert.equal(metrics.groups['access:2xx'].count,1);assert.equal(metrics.groups['local-data:2xx'].count,1);
 const output=JSON.stringify({metrics,logs});
 assert.ok(!output.includes(passcode)&&!output.includes(cookie)&&!output.includes('never-log-this'));
 assert.ok(logs.every(l=>JSON.parse(l).event==='http_request'));
});
