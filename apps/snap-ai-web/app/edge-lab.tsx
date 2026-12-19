'use client';
import {useEffect,useRef,useState} from 'react';
import {features,predict} from './edge-model.mjs';
import model from './edge-weights.json';
type Result={label:string|null;distance:number|null;margin:number|null;reason:string;meanBrightness:number;contrastRange:number;ms:number};
export default function EdgeLab({file}:{file:File|null}){
 const [result,setResult]=useState<Result|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const generation=useRef(0);
 useEffect(()=>{generation.current++;setResult(null);setError('');setBusy(false);return()=>{generation.current++;};},[file]);
 async function analyze(){
  if(!file||busy)return;
  const g=generation.current;setBusy(true);setResult(null);setError('');
  let bitmap:ImageBitmap|undefined;
  try{
   if(file.size>5*1024*1024||!['image/png','image/jpeg'].includes(file.type))throw Error('Choose a PNG or JPEG up to 5 MB.');
   // Inspect header dimensions first with the browser's decoder; use a reduced bitmap.
   // File size limits do not guarantee a bounded native decode. Do not use hostile images.
   const start=performance.now();
   bitmap=await createImageBitmap(file,{resizeWidth:96,resizeHeight:96,resizeQuality:'high'});
   const canvas=document.createElement('canvas');canvas.width=96;canvas.height=96;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Canvas unavailable.');
   ctx.drawImage(bitmap,0,0,96,96);
   const f=features(ctx.getImageData(0,0,96,96).data,96,96);if(!f)throw Error('Unsupported input.');
   const p=predict(model,f.vector);
   if(g===generation.current)setResult({...p,...f.quality,ms:Math.round(performance.now()-start)});
  }catch(e){if(g===generation.current)setError(e instanceof Error?e.message:'Local analysis failed.');}
  finally{bitmap?.close();if(g===generation.current)setBusy(false);}
 }
 return <article className="panel" style={{marginTop:16}}><div className="eyebrow">ON-DEVICE / NO NETWORK</div><h2>Experimental shape classifier</h2><p>Recognizes a single dark, upright circle, square or triangle on a light background. This model was trained on generated shapes, not photographs. It cannot identify general objects or read text. The image stays in this browser for this operation.</p><button className="secondary" disabled={!file||busy} onClick={analyze}>{busy?'Running locally…':'Run local model'}</button>{error&&<p role="alert">{error}</p>}{result&&<div className="guide" aria-live="polite"><h2>{result.label||'No reliable shape match'}</h2><p>{result.reason}</p><dl><dt>Prototype distance (lower is closer)</dt><dd>{result.distance??'Not applicable'}</dd><dt>Match separation (not a probability)</dt><dd>{result.margin??'Not applicable'}</dd><dt>Sample mean brightness / 255</dt><dd>{result.meanBrightness}</dd><dt>Sample contrast range / 255</dt><dd>{result.contrastRange}</dd><dt>Local decode and inference time</dt><dd>{result.ms} ms</dd></dl><small>Model: {model.version}. Synthetic domain only; a match is not proof of an object's identity.</small></div>}</article>;
}
