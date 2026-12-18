const $=id=>document.getElementById(id);
let previewUrl;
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
    const res=await fetch('/api/v1/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image,question:$('question').value,consent:$('consent').checked})});
    const result=await res.json();if(!res.ok)throw new Error(result.error||'Analysis failed.');
    $('metadata').textContent=JSON.stringify(result.metadata,null,2);
    $('answer').textContent=[result.answer,result.notice].filter(Boolean).join('\n\n');
  }catch(err){$('answer').textContent=err.message||'Analysis failed.';}finally{$('submit').disabled=false;}
});
