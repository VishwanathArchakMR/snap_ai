import assert from 'node:assert/strict';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createServer} from '../../services/ai-service/server.mjs';
const dir=await mkdtemp(join(tmpdir(),'snap-shared-auth-')),env={SNAP_SHARED_AUTH_TOKEN:process.env.SNAP_SHARED_AUTH_TOKEN,SNAP_STORAGE:'sqlite-partitioned',SNAP_DATA_KEY:'ab'.repeat(32)},passcode='shared-auth-test-code-123456789',password='test-password-123456';
assert.ok(env.SNAP_SHARED_AUTH_TOKEN);
let server;async function start(){server=createServer({env,dataDir:dir,passcode});await new Promise(r=>server.listen(0,'127.0.0.1',r));}
async function stop(){if(server){const s=server;server=null;await new Promise(r=>s.close(r));}}
const post=(path,body,cookie='')=>fetch('http://127.0.0.1:'+server.address().port+'/api/v1/'+path,{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(body)});
const get=(path,cookie='')=>fetch('http://127.0.0.1:'+server.address().port+'/api/v1/'+path,{headers:{cookie}});
const cookie=r=>{assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0];};
try{
 await start();const guest=cookie(await post('login',{code:passcode}));assert.equal((await post('account/register',{username:'alice',password},guest)).status,201);
 const first=cookie(await post('account/login',{username:'alice',password},guest)),second=cookie(await post('account/login',{username:'alice',password}));
 await stop();await start();assert.equal((await get('library/list',first)).status,200);
 assert.equal((await post('account/password',{password,newPassword:'new-password-123456'},first)).status,200);
 for(const c of [first,second])assert.equal((await get('library/list',c)).status,401);
 const fresh=cookie(await post('account/login',{username:'alice',password:'new-password-123456'}));assert.equal((await post('account/delete',{password:'new-password-123456'},fresh)).status,200);assert.equal((await get('library/list',fresh)).status,401);
 console.log('Existing authentication uses Redis session registry across restart; password rotation and deletion revoke sessions.');
}finally{await stop();await rm(dir,{recursive:true,force:true});}
