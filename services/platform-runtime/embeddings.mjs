// Explicit opt-in only; never called by the background worker.
export async function embeddings(env,texts,consent,fetchImpl=fetch){
 if(consent!==true)throw Error('Explicit embedding-provider consent required.');
 if(!env.SNAP_EMBEDDING_OPENAI_KEY)throw Error('Embedding provider not configured.');
 if(!Array.isArray(texts)||!texts.length||texts.length>16||texts.some(t=>typeof t!=='string'||!t.trim()||t.length>2000))throw Error('Invalid embedding input.');
 const res=await fetchImpl('https://api.openai.com/v1/embeddings',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+env.SNAP_EMBEDDING_OPENAI_KEY,'Content-Type':'application/json'},body:JSON.stringify({model:'text-embedding-3-small',input:texts,dimensions:1536})});
 if(!res.ok)throw Error('Embedding provider unavailable; no fallback.');
 const data=await res.json();
 if(!Array.isArray(data.data)||data.data.length!==texts.length)throw Error('Invalid embedding response.');
 const ordered=[...data.data].sort((a,b)=>a.index-b.index);
 const output=ordered.map((row,i)=>{if(row.index!==i||!Array.isArray(row.embedding)||row.embedding.length!==1536||row.embedding.some(x=>typeof x!=='number'||!Number.isFinite(x)))throw Error('Invalid embedding response.');return row.embedding;});
 return {model:'text-embedding-3-small',embeddings:output};
}
