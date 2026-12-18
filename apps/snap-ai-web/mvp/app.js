const $=id=>document.getElementById(id);
let previewUrl;
async function api(path,body){
  const res=await fetch(path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await res.json();
  if(res.status===401&&path!=='/api/v1/login'){show(false);throw new Error('Session expired. Unlock again.');}
  if(!res.ok)throw new Error(data.error||'Request failed.');
  return data;
}
function show(on){$('gate').hidden=on;$('workspace').hidden=!on;if(!on){$('image').value='';$('question').value='';$('consent').checked=false;$('remember').checked=false;$('preview').hidden=true;if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=undefined;$('metadata').textContent='';$('answer').textContent='';$('history').replaceChildren();}}
async function history(){const data=await api('/api/v1/history');const el=$('history');el.replaceChildren();if(!data.items.length){el.textContent='No saved results in this session.';return;}for(const item of data.items){const entry=document.createElement('div');entry.className='history-item';const title=document.createElement('strong');title.textContent=item.question||'Image analysis';const text=document.createElement('p');text.textContent=new Date(item.at).toLocaleString()+' · '+item.mode+' · '+item.metadata.width+' × '+item.metadata.height;const result=document.createElement('p');result.textContent=item.answer||item.notice;entry.append(title,text,result);el.append(entry);}}
$('login').addEventListener('submit',async e=>{e.preventDefault();try{await api('/api/v1/login',{code:$('code').value});$('code').value='';$('login-message').textContent='';show(true);await history();}catch(err){$('login-message').textContent=err.message;}});
$('logout').addEventListener('click',async()=>{try{await api('/api/v1/logout',{});show(false);}catch(err){$('answer').textContent=err.message;}});
$('clear').addEventListener('click',async()=>{try{await api('/api/v1/history/clear',{});await history();}catch(err){$('answer').textContent=err.message;}});
api('/api/v1/session').then(async d=>{show(d.authenticated);if(d.authenticated)await history();}).catch(err=>$('login-message').textContent=err.message);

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
