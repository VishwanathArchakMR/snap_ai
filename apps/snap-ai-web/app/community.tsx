'use client';
import {useState,useEffect,useRef,type FormEvent} from 'react';
type Member={id:string;username:string;name:string;bio:string};
type Post={id:string;author:Member;text:string;at:string;likes:number;liked:boolean;mine:boolean};
type Message={id:string;from:Member;to:Member;text:string;at:string;mine:boolean};
type Settings={enabled:boolean;name:string;bio:string;blocked:{id:string;username:string}[]};
type Snapshot={members:Member[];posts:Post[];messages:Message[];unread:number};
async function request<T>(action:string,body?:object):Promise<T>{
 const r=await fetch('/bridge/api/v1/community/'+action,{cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
 const d=await r.json();if(!r.ok)throw Error(d.error||'Community unavailable.');return d;
}
export default function Community({userId}:{userId:string}){
 const [settings,setSettings]=useState<Settings|null>(null),[snapshot,setSnapshot]=useState<Snapshot|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [name,setName]=useState(''),[bio,setBio]=useState(''),[enabled,setEnabled]=useState(false),[post,setPost]=useState(''),[peer,setPeer]=useState(''),[message,setMessage]=useState('');
 const locked=useRef(false);
 const alive=useRef(true);
 useEffect(()=>{alive.current=true;request<Settings>('settings').then(d=>{if(alive.current){setSettings(d);setName(d.name);setBio(d.bio);setEnabled(d.enabled);}}).catch(e=>{if(alive.current)setError(e instanceof Error?e.message:'Community unavailable.');});return()=>{alive.current=false;};},[userId]);
 useEffect(()=>{
  if(!settings?.enabled){setSnapshot(null);return;}
  let stopped=false;let pending=false;
  async function poll(){if(pending||locked.current)return;pending=true;try{const d=await request<Snapshot>('snapshot');if(!stopped&&!locked.current)setSnapshot(d);}catch(e){if(!stopped){setSnapshot(null);setError(e instanceof Error?e.message:'Community unavailable.');}}finally{pending=false;}}
  void poll();const timer=setInterval(poll,3000);
  return()=>{stopped=true;clearInterval(timer);};
 },[settings?.enabled,userId]);
 async function mutate(action:string,body:object,after?:()=>void){
  if(locked.current)return;locked.current=true;setBusy(true);setError('');
  try{if(action==='settings'){const d=await request<Settings>(action,body);if(alive.current)setSettings(d);if(d.enabled){const snap=await request<Snapshot>('snapshot');if(alive.current)setSnapshot(snap);}else if(alive.current){setSnapshot(null);setPeer('');setMessage('');setPost('');}}
   else {await request(action,body);const [d,s]=await Promise.all([request<Snapshot>('snapshot'),request<Settings>('settings')]);if(alive.current){setSnapshot(d);setSettings(s);}}
   if(alive.current)after?.();
  }catch(e){if(alive.current)setError(e instanceof Error?e.message:'Request failed.');}finally{locked.current=false;if(alive.current)setBusy(false);}
 }
 const submit=(action:string,body:object,after?:()=>void)=>(e:FormEvent)=>{e.preventDefault();void mutate(action,body,after);};
 const report=(kind:string,target:string)=>{const reason=prompt('Report reason: spam, harassment, or other','other');if(reason&&['spam','harassment','other'].includes(reason))void mutate('report',{kind,target,reason});};
 if(!settings)return <article className="panel">{error||'Loading community…'}</article>;
 return <><article className="panel"><h2>Community profile</h2><p>Opt in to share your display name, username, bio and posts with other enabled accounts on this local server. Private AI conversations are never shared automatically. Direct messages are stored unencrypted on the server.</p><form onSubmit={submit('settings',{name,bio,enabled})}><label>Display name<input value={name} onChange={e=>setName(e.target.value)} required maxLength={60}/></label><label>Bio<textarea value={bio} onChange={e=>setBio(e.target.value)} maxLength={200}/></label><label className="check"><input type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/>Enable local community (disabling hides my profile and content)</label><button disabled={busy}>Save profile</button></form>{settings.blocked.map(b=><div className="row" key={b.id}><span>Blocked: {b.username}</span><button className="secondary" disabled={busy} onClick={()=>mutate('unblock',{target:b.id})}>Unblock</button></div>)}</article>
 {error&&<p role="alert">{error}</p>}
 {settings.enabled&&snapshot&&<div className="grid" style={{marginTop:16}}><article className="panel"><h2>Community feed</h2><p>Refreshes every three seconds while open.</p><form onSubmit={submit('post',{text:post},()=>setPost(''))}><label>New text post<textarea required maxLength={1000} value={post} onChange={e=>setPost(e.target.value)}/></label><button disabled={busy}>Publish to local community</button></form>{snapshot.posts.map(p=><div className="guide" key={p.id}><b>{p.author.name}</b><small>@{p.author.username} · {new Date(p.at).toLocaleString()}</small><p className="answer">{p.text}</p><button className="secondary" disabled={busy} onClick={()=>mutate('like',{target:p.id})}>{p.liked?'Unlike':'Like'} · {p.likes}</button>{p.mine?<button className="danger" disabled={busy} onClick={()=>{if(confirm('Delete this post?'))void mutate('delete-post',{target:p.id});}}>Delete post</button>:<button className="secondary" disabled={busy} onClick={()=>report('post',p.id)}>Report and hide</button>}</div>)}</article><article className="panel"><h2>Direct messages · {snapshot.unread} unread</h2><button className="secondary" disabled={busy} onClick={()=>mutate('read',{})}>Mark all read</button><label>Recipient<select value={peer} onChange={e=>setPeer(e.target.value)}><option value="">Select member</option>{snapshot.members.map(m=><option key={m.id} value={m.id}>{m.name} (@{m.username})</option>)}</select></label>{snapshot.members.filter(m=>m.id===peer).map(m=><div key={m.id}><p>{m.bio}</p><button className="danger" disabled={busy} onClick={()=>{if(confirm('Block this member?'))void mutate('block',{target:m.id},()=>setPeer(''));}}>Block member</button></div>)}<div className="thread">{snapshot.messages.filter(m=>peer&&(m.from.id===peer||m.to.id===peer)).map(m=><div className={'bubble '+(m.mine?'user':'assistant')} key={m.id}><b>{m.mine?'You':m.from.name}</b><p>{m.text}</p><small>{new Date(m.at).toLocaleString()}</small>{m.mine?<button className="secondary" disabled={busy} onClick={()=>mutate('delete-message',{target:m.id})}>Delete for everyone</button>:<button className="secondary" disabled={busy} onClick={()=>report('message',m.id)}>Report and hide</button>}</div>)}</div><form onSubmit={submit('message',{target:peer,text:message},()=>setMessage(''))}><label>Message<textarea value={message} onChange={e=>setMessage(e.target.value)} required maxLength={1000}/></label><button disabled={busy||!snapshot.members.some(m=>m.id===peer)}>Send</button></form><p>Reports hide content for you and are stored for local operator review; they do not trigger automatic global removal.</p></article></div>}</>;
}
