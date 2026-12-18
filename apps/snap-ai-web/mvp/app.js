const $=id=>document.getElementById(id);
let previewUrl, currentUser=null, selectedChat='', chatGeneration=0;
async function api(path,body){
  const res=await fetch(path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await res.json();
  if(res.status===401&&!['/api/v1/login','/api/v1/account/login','/api/v1/account/delete'].includes(path)){show(false);throw new Error('Session expired. Unlock again.');}
  if(!res.ok)throw new Error(data.error||'Request failed.');
  return data;
}
function show(on,user=null){$('recommend-query').value='';$('recommend-results').replaceChildren();$('recommend-status').textContent='';$('preferences-status').textContent='';$('preferences').hidden=!user;for(const input of $('preferences').querySelectorAll('[name=category]'))input.checked=false;currentUser=on?user:null;selectedChat='';chatGeneration++;$('identity').textContent=user?user.username:'Local guest';$('registration').hidden=!!user;$('chat-panel').hidden=!user;$('chat-form').hidden=true;$('chat-delete').hidden=true;$('chat-thread').replaceChildren();$('chat-list').replaceChildren(new Option('Choose a conversation',''));$('chat-message').value='';$('chat-consent').checked=false;$('chat-status').textContent='';$('delete-password').value='';$('new-password').value='';$('register-message').textContent='';$('gate').hidden=on;$('workspace').hidden=!on;if(!on){$('image').value='';$('question').value='';$('consent').checked=false;$('remember').checked=false;$('preview').hidden=true;if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=undefined;$('metadata').textContent='';$('answer').textContent='';$('history').replaceChildren();}}
async function history(){const data=await api('/api/v1/history');const el=$('history');el.replaceChildren();if(!data.items.length){el.textContent='No saved results in this session.';return;}for(const item of data.items){const entry=document.createElement('div');entry.className='history-item';const title=document.createElement('strong');title.textContent=item.question||'Image analysis';const text=document.createElement('p');text.textContent=new Date(item.at).toLocaleString()+' · '+item.mode+' · '+item.metadata.width+' × '+item.metadata.height;const result=document.createElement('p');result.textContent=item.answer||item.notice;entry.append(title,text,result);el.append(entry);}}
$('login').addEventListener('submit',async e=>{e.preventDefault();try{await api('/api/v1/login',{code:$('code').value});$('code').value='';$('login-message').textContent='';show(true);await history();}catch(err){$('login-message').textContent=err.message;}});
$('logout').addEventListener('click',async()=>{try{await api('/api/v1/logout',{});show(false);}catch(err){$('answer').textContent=err.message;}});
$('clear').addEventListener('click',async()=>{try{await api('/api/v1/history/clear',{});await history();}catch(err){$('answer').textContent=err.message;}});
api('/api/v1/session').then(async d=>{show(d.authenticated,d.user);if(d.authenticated){await history();if(d.user){await listChats();await loadPreferences();}}}).catch(err=>$('login-message').textContent=err.message);

$('image').addEventListener('change',()=>{
  if(previewUrl)URL.revokeObjectURL(previewUrl);
  const f=$('image').files[0];$('preview').hidden=true;
  if(f&&['image/png','image/jpeg'].includes(f.type)&&f.size<=5*1024*1024){previewUrl=URL.createObjectURL(f);$('preview').src=previewUrl;$('preview').hidden=false;}
});
fetch('/health').then(r=>r.json()).then(d=>$('status').textContent=d.visionConfigured?'VISION CONFIGURED':'LOCAL METADATA MODE').catch(()=>$('status').textContent='SERVICE OFFLINE');
$('form').addEventListener('submit',async e=>{
  e.preventDefault();const f=$('image').files[0];$('metadata').textContent='';$('answer').textContent='Analyzing…';
  if(!f||!['image/png','image/jpeg'].includes(f.type)||f.size>5*1024*1024){$('answer').textContent='Choose a PNG or JPEG under 5 MB.';return;}
  $('submit').disabled=true;
  try{
    const image=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(f);});
    const result=await api('/api/v1/analyze',{image,question:$('question').value,consent:$('consent').checked,remember:$('remember').checked});
    $('metadata').textContent=JSON.stringify(result.metadata,null,2);
    $('answer').textContent=[result.answer,result.notice].filter(Boolean).join('\n\n');
    await history();
  }catch(err){$('answer').textContent=err.message||'Analysis failed.';}finally{$('submit').disabled=false;}
});

async function listChats(){
 const generation=chatGeneration;const data=await api('/api/v1/conversations');if(generation!==chatGeneration||!currentUser)return;
 const el=$('chat-list');el.replaceChildren(new Option('Choose a conversation',''));
 for(const c of data.items)el.add(new Option(c.title,c.id));el.value=selectedChat;
}
function renderChat(c){
 const el=$('chat-thread');el.replaceChildren();
 for(const message of c.messages){const node=document.createElement('div');node.className='history-item';const label=document.createElement('strong');label.textContent=message.role==='user'?'You':'Snap AI';const p=document.createElement('p');p.textContent=message.text;node.append(label,p);el.append(node);}
 $('chat-form').hidden=false;$('chat-delete').hidden=false;
}
$('account-login').addEventListener('submit',async e=>{
 e.preventDefault();try{const d=await api('/api/v1/account/login',{username:$('username').value,password:$('password').value});$('password').value='';$('login-message').textContent='';show(true,d.user);await history();await listChats();await loadPreferences();}catch(err){$('password').value='';$('login-message').textContent=err.message;}
});
$('register').addEventListener('submit',async e=>{
 e.preventDefault();try{await api('/api/v1/account/register',{username:$('new-user').value,password:$('new-password').value});$('register-message').textContent='Account created. Sign out and sign in with your new username and password.';}catch(err){$('register-message').textContent=err.message;}finally{$('new-password').value='';}
});
$('new-chat').addEventListener('submit',async e=>{
 e.preventDefault();try{const c=await api('/api/v1/conversations',{title:$('chat-title').value});if(!currentUser)return;selectedChat=c.id;$('chat-title').value='';await listChats();if(selectedChat===c.id)renderChat(c);}catch(err){$('chat-status').textContent=err.message;}
});
$('chat-list').addEventListener('change',async()=>{
 selectedChat=$('chat-list').value;const cid=selectedChat;$('chat-form').hidden=true;$('chat-delete').hidden=true;$('chat-thread').replaceChildren();if(!cid)return;
 try{const c=await api('/api/v1/conversations/'+cid);if(selectedChat===cid)renderChat(c);}catch(err){$('chat-status').textContent=err.message;}
});
$('chat-form').addEventListener('submit',async e=>{
 e.preventDefault();const cid=selectedChat;if(!cid)return;$('chat-send').disabled=true;$('chat-status').textContent='Waiting for AI response…';
 try{const c=await api('/api/v1/conversations/'+cid+'/message',{message:$('chat-message').value,consent:$('chat-consent').checked});if(selectedChat===cid){renderChat(c);$('chat-message').value='';$('chat-status').textContent='Reply saved locally.';}await listChats();}catch(err){$('chat-status').textContent=err.message;}finally{$('chat-send').disabled=false;$('chat-consent').checked=false;}
});
$('chat-delete').addEventListener('click',async()=>{
 const cid=selectedChat;if(!cid||!confirm('Delete this saved conversation?'))return;
 try{await api('/api/v1/conversations/'+cid+'/delete',{});selectedChat='';$('chat-thread').replaceChildren();$('chat-form').hidden=true;$('chat-delete').hidden=true;await listChats();$('chat-status').textContent='Conversation deleted.';}catch(err){$('chat-status').textContent=err.message;}
});
$('account-delete').addEventListener('submit',async e=>{
 e.preventDefault();if(!confirm('Permanently delete this local account and its saved conversations?'))return;
 try{await api('/api/v1/account/delete',{password:$('delete-password').value});show(false);$('login-message').textContent='Local account deleted.';}catch(err){$('chat-status').textContent=err.message;}finally{$('delete-password').value='';}
});

async function loadPreferences(){
 const generation=chatGeneration,d=await api('/api/v1/preferences');
 if(generation!==chatGeneration||!currentUser)return;
 for(const input of $('preferences').querySelectorAll('[name=category]'))input.checked=d.categories.includes(input.value);
}
$('preferences').addEventListener('submit',async e=>{
 e.preventDefault();const generation=chatGeneration;
 try{await api('/api/v1/preferences',{categories:[...$('preferences').querySelectorAll('[name=category]:checked')].map(x=>x.value)});if(generation===chatGeneration)$('preferences-status').textContent='Preferences saved locally.';}catch(err){if(generation===chatGeneration)$('preferences-status').textContent=err.message;}
});
$('use-context').addEventListener('click',()=>{
 const question=$('question').value.trim(),answer=$('answer').textContent.trim();
 $('recommend-query').value=(question||answer).slice(0,1000);$('recommend-query').focus();
});
$('recommend-form').addEventListener('submit',async e=>{
 e.preventDefault();const generation=chatGeneration;const button=$('recommend-form').querySelector('button[type=submit]')||$('recommend-form').lastElementChild;
 button.disabled=true;$('recommend-results').replaceChildren();$('recommend-status').textContent='Searching local catalogue…';
 try{
   const d=await api('/api/v1/recommendations',{query:$('recommend-query').value});
   if(generation!==chatGeneration)return;
   $('recommend-status').textContent=d.notice;
   for(const guide of d.results){
     const card=document.createElement('div');card.className='history-item';
     const title=document.createElement('h3');title.textContent=guide.title;
     const meta=document.createElement('p');meta.textContent=guide.category+' · matched: '+guide.matchedTerms.join(', ')+(guide.preferred?' · preferred category':'');
     const evidence=document.createElement('p');evidence.textContent=guide.evidence;
     const steps=document.createElement('ol');
     for(const action of guide.actions){const li=document.createElement('li');li.textContent=action;steps.append(li);}
     const source=document.createElement('a');source.href='/api/v1/knowledge/'+encodeURIComponent(guide.source.entryId);source.target='_blank';source.rel='noopener noreferrer';source.textContent='Local source: '+guide.source.entryId+' / '+guide.source.version;
     card.append(title,meta,evidence,steps,source);$('recommend-results').append(card);
   }
 }catch(err){if(generation===chatGeneration)$('recommend-status').textContent=err.message;}finally{button.disabled=false;}
});
