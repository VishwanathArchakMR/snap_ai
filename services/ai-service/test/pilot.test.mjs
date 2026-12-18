import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze,inspectImage,InputError} from '../src/analysis/vision.mjs';
import {createServer} from '../server.mjs';
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2uoAAAAASUVORK5CYII=';
test('inspect PNG dimensions and reject invalid input',()=>{assert.equal(inspectImage(png).width,1);assert.throws(()=>inspectImage('data:image/png;base64,AAAA'),InputError);assert.throws(()=>inspectImage(png.replace('image/png','image/jpeg')),InputError);});
test('no provider call without explicit consent',async()=>{const r=await analyze({image:png},{env:{OPENAI_API_KEY:'test',SNAP_VISION_MODEL:'test'},fetchImpl:()=>assert.fail('unexpected network')});assert.equal(r.mode,'metadata');});
test('missing configuration does not invent AI answer',async()=>{const r=await analyze({image:png,consent:true},{env:{},fetchImpl:()=>assert.fail('unexpected network')});assert.equal(r.answer,null);});
test('consented provider request and parsed response',async()=>{const r=await analyze({image:png,consent:true,question:'What is visible?'},{env:{OPENAI_API_KEY:'test',SNAP_VISION_MODEL:'test'},fetchImpl:async(url,opts)=>{assert.equal(url,'https://api.openai.com/v1/responses');const body=JSON.parse(opts.body);assert.equal(body.store,false);assert.equal(body.input[0].content[1].image_url,png);return {ok:true,json:async()=>({output:[{type:'message',content:[{type:'output_text',text:'Test answer'}]}]})};}});assert.equal(r.answer,'Test answer');assert.equal(r.mode,'vision');});
test('HTTP health, web UI, and analysis',async t=>{const passcode='test-local-access-code-123456';const s=createServer({env:{},passcode});await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>s.close(resolve)));const url='http://127.0.0.1:'+s.address().port;assert.equal((await (await fetch(url+'/health')).json()).status,'ok');assert.match(await (await fetch(url)).text(),/Snap\. Ask\. Understand/);const unauthorized=await fetch(url+'/api/v1/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image:png})});assert.equal(unauthorized.status,401);const login=await fetch(url+'/api/v1/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:passcode})});assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];const res=await fetch(url+'/api/v1/analyze',{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify({image:png})});assert.equal(res.status,200);assert.equal((await res.json()).mode,'metadata');const bad=await fetch(url+'/api/v1/analyze',{method:'POST',headers:{'Content-Type':'application/json',cookie},body:'{}'});assert.equal(bad.status,400);});

test('session history is opt-in and logout invalidates access',async t=>{
 const code='test-access-code-abcdefghijkl';const s=createServer({env:{},passcode:code});await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>s.close(resolve)));const base='http://127.0.0.1:'+s.address().port;
 const post=(path,body,cookie='',origin)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',cookie,...(origin?{origin}:{})},body:JSON.stringify(body)});
 const login=await post('/api/v1/login',{code});assert.equal(login.status,200);assert.match(login.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);const cookie=login.headers.get('set-cookie').split(';')[0];
 assert.equal((await post('/api/v1/analyze',{image:png,remember:true},cookie,'https://example.com')).status,403);
 assert.equal((await post('/api/v1/analyze',{image:png},cookie)).status,200);
 const list=async()=> (await (await fetch(base+'/api/v1/history',{headers:{cookie}})).json()).items;
 assert.equal((await list()).length,0);
 assert.equal((await post('/api/v1/analyze',{image:png,remember:true,question:'test'},cookie)).status,200);
 const items=await list();assert.equal(items.length,1);assert.equal(items[0].question,'test');assert.equal('image' in items[0],false);
 assert.equal((await post('/api/v1/history/clear',{},cookie)).status,200);assert.equal((await list()).length,0);
 assert.equal((await post('/api/v1/logout',{},cookie)).status,200);assert.equal((await fetch(base+'/api/v1/history',{headers:{cookie}})).status,401);
});
