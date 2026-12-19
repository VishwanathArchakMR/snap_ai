import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
export class LocalVisionError extends Error {constructor(status,message){super(message);this.status=status;}}
export function localCapabilities(env){return {ocr:!!env.SNAP_LOCAL_PYTHON,classification:!!(env.SNAP_LOCAL_PYTHON&&env.SNAP_MODEL_DIR)};}
export async function localVision(engine,image,metadata,{env=process.env}={}){
 const caps=localCapabilities(env);
 if(!caps[engine])throw new LocalVisionError(503,'Local engine not configured. See docs/local-intelligence.md.');
 if(metadata.width*metadata.height>16000000)throw new LocalVisionError(400,'Local inference supports up to 16 megapixels.');
 const bytes=Buffer.from(image.slice(image.indexOf(',')+1),'base64');
 const args=[fileURLToPath(new URL('./local_worker.py',import.meta.url)),engine];
 if(engine==='classification')args.push(env.SNAP_MODEL_DIR);
 // Do not pass provider keys or other application secrets to the worker.
 const childEnv={};
 for(const k of ['PATH','Path','SystemRoot','SYSTEMROOT','WINDIR','TEMP','TMP','TMPDIR','TESSDATA_PREFIX','LD_LIBRARY_PATH'])if(process.env[k])childEnv[k]=process.env[k];
 childEnv.PYTHONUTF8='1';childEnv.OMP_THREAD_LIMIT='2';childEnv.OPENBLAS_NUM_THREADS='1';
 const result=await new Promise((resolve,reject)=>{
  const proc=spawn(env.SNAP_LOCAL_PYTHON,args,{stdio:['pipe','pipe','ignore'],env:childEnv,windowsHide:true});
  let total=0,done=false;const chunks=[];
  const timer=setTimeout(()=>{proc.kill();finish(new LocalVisionError(504,'Local engine timed out.'));},25000);
  function finish(error,value){if(done)return;done=true;clearTimeout(timer);if(error)reject(error);else resolve(value);}
  proc.on('error',()=>finish(new LocalVisionError(503,'Local runtime unavailable.')));
  proc.stdin.on('error',()=>{});
  proc.stdout.on('data',chunk=>{total+=chunk.length;if(total>65536){proc.kill();finish(new LocalVisionError(502,'Local engine output too large.'));}else chunks.push(chunk);});
  proc.on('close',code=>{
   if(done)return;
   try{const out=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if(code!==0||out.error){finish(new LocalVisionError(out.error==='invalid_image'?400:503,out.error==='invalid_image'?'Image could not be safely decoded.':'Local engine unavailable. Check installation and model files.'));return;}
    finish(null,out);
   }catch{finish(new LocalVisionError(502,'Invalid local engine response.'));}
  });
  proc.stdin.end(bytes);
 });
 if(engine==='ocr'){
  if(typeof result.text!=='string'||result.text.length>8000)throw new LocalVisionError(502,'Invalid OCR result.');
  return {mode:'ocr',metadata,answer:result.text||null,notice:'Local English OCR; verify text against the image. No external provider used.',engine:'tesseract-eng',elapsedMs:result.elapsedMs};
 }
 if(!Array.isArray(result.predictions)||result.predictions.length!==5||result.predictions.some(p=>typeof p.label!=='string'||p.label.length>250||!Number.isFinite(p.score)||p.score<0||p.score>1))throw new LocalVisionError(502,'Invalid classification result.');
 const answer=result.predictions[0].score>=0.35?result.predictions.map(p=>p.label+' — '+(p.score*100).toFixed(1)+'%').join('\n'):null;
 return {mode:'classification',metadata,answer,notice:answer?'Local MobileNetV2 ImageNet class predictions, not object detection or calibrated confidence. Verify results.':'No sufficiently strong match among the fixed ImageNet categories. No external provider used.',engine:'mobilenetv2-12',predictions:result.predictions,elapsedMs:result.elapsedMs};
}
