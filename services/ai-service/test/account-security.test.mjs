import test from 'node:test';import assert from 'node:assert/strict';import {createServer} from '../server.mjs';
test('account export excludes credentials and other accounts; password rotation revokes all sessions',async t=>{
 const code='security-test-access-123456789',password='test-password-123456',newPassword='new-password-123456';const s=createServer({passcode:code,env:{}});
 await new Promise(r=>s.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>s.close(r)));
 const base='http://127.0.0.1:'+s.address().port+'/api/v1/';
 const post=(path,body,cookie='')=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(body)});
 const cookie=r=>r.headers.get('set-cookie').split(';')[0],guest=cookie(await post('login',{code}));
 await post('account/register',{username:'alice',password},guest);await post('account/register',{username:'bobby',password},guest);
 const login=(username,p)=>post('account/login',{username,password:p});
 const u=cookie(await login('alice',password)),otherSession=cookie(await login('alice',password)),v=cookie(await login('bobby',password));
 await post('library/add',{title:'Mine',text:'my private text',save:true},u);await post('library/add',{title:'Other',text:'other private text',save:true},v);
 assert.equal((await post('account/export',{password,confirm:false},u)).status,400);
 const exported=await (await post('account/export',{password,confirm:true},u)).json();assert.equal(exported.documents[0].text,'my private text');assert.ok(!JSON.stringify(exported).includes('other private text'));assert.ok(!JSON.stringify(exported).includes('passwordHash'));
 assert.equal((await post('account/password',{password,newPassword},u)).status,200);
 for(const c of [u,otherSession])assert.equal((await fetch(base+'library/list',{headers:{cookie:c}})).status,401);
 assert.equal((await login('alice',password)).status,401);assert.equal((await login('alice',newPassword)).status,200);
 assert.equal((await fetch(base+'library/list',{headers:{cookie:v}})).status,200);
});
