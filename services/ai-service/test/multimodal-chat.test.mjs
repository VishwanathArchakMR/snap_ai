import test from 'node:test';import assert from 'node:assert/strict';import {createServer} from '../server.mjs';
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2uoAAAAASUVORK5CYII=';
test('multimodal chat requires consent, routes to vision model and never stores pixels',async t=>{
 const inputs=[],code='image-chat-test-code-123456789',password='test-password-123456';
 const s=createServer({passcode:code,env:{OPENAI_API_KEY:'mock',SNAP_VISION_MODEL:'mock-vision',SNAP_CHAT_MODEL:'mock-text'},fetchImpl:async(_,opts)=>{inputs.push(JSON.parse(opts.body));return {ok:true,json:async()=>({output:[{type:'message',content:[{type:'output_text',text:'Mock interpretation'}]}]})};}});
 await new Promise(r=>s.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>s.close(r)));
 const base='http://127.0.0.1:'+s.address().port+'/api/v1/';
 const post=(path,body,cookie='')=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(body)});
 const cookie=r=>r.headers.get('set-cookie').split(';')[0];const guest=cookie(await post('login',{code}));
 await post('account/register',{username:'visionuser',password},guest);
 const u=cookie(await post('account/login',{username:'visionuser',password},guest));
 const c=await (await post('conversations',{title:'Image chat'},u)).json();const path='conversations/'+c.id+'/message';
 assert.equal((await post(path,{message:'Describe',image:png},u)).status,400);
 assert.equal((await post(path,{message:'Describe',image:'invalid',consent:true},u)).status,400);assert.equal(inputs.length,0);
 const first=await post(path,{message:'Describe',image:png,consent:true},u);assert.equal(first.status,200);
 const saved=await first.json();assert.equal(inputs[0].model,'mock-vision');assert.equal(inputs[0].input.at(-1).content[1].image_url,png);assert.equal(inputs[0].store,false);
 assert.ok(!JSON.stringify(saved).includes('base64'));assert.match(saved.messages[0].text,/image bytes not retained/);
 const second=await post(path,{message:'Explain your prior answer',consent:true},u);assert.equal(second.status,200);assert.equal(inputs[1].model,'mock-text');assert.ok(!JSON.stringify(inputs[1]).includes(png));
});
