import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
export class ExtractionError extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(status,message)=>{throw new ExtractionError(status,message);};
export const MAX_DOCUMENT_BYTES=2*1024*1024;
export function decodeDocument(file,format){
 if(!['pdf','docx'].includes(format)||typeof file!=='string'||file.length>Math.ceil(MAX_DOCUMENT_BYTES/3)*4||! /^[A-Za-z0-9+/]+={0,2}$/.test(file)||file.length%4)fail(400,'Choose a valid PDF or DOCX up to 2 MB.');
 const bytes=Buffer.from(file,'base64');
 if(bytes.length>MAX_DOCUMENT_BYTES||bytes.toString('base64')!==file)fail(400,'Invalid document encoding.');
 if(format==='pdf'&&bytes.subarray(0,5).toString()!=='%PDF-')fail(400,'Invalid PDF header.');
 if(format==='docx'&&bytes.subarray(0,4).toString('hex')!=='504b0304')fail(400,'Invalid DOCX header.');
 return bytes;
}
export function extractDocument(file,format,{env=process.env}={}){
 const bytes=decodeDocument(file,format);
 const python=env.SNAP_DOCUMENT_PYTHON;
 if(!python)fail(503,'Local document extraction is not configured.');
 return new Promise((resolve,reject)=>{
  const child=spawn(python,[fileURLToPath(new URL('./document_worker.py',import.meta.url)),format],{env:Object.fromEntries(['PATH','SystemRoot','TEMP','TMP','LANG'].filter(k=>env[k]).map(k=>[k,env[k]])),stdio:['pipe','pipe','ignore'],windowsHide:true});
  let size=0,chunks=[],finished=false;
  const finish=(error,value)=>{if(finished)return;finished=true;clearTimeout(timer);if(error){child.kill();reject(error);}else resolve(value);};
  const timer=setTimeout(()=>finish(new ExtractionError(504,'Document extraction timed out.')),18000);
  child.on('error',()=>finish(new ExtractionError(503,'Local document extractor unavailable.')));
  child.stdin.on('error',()=>{});child.stdout.on('data',b=>{size+=b.length;if(size>400000)finish(new ExtractionError(422,'Extracted document exceeds the supported limit.'));else chunks.push(b);});
  child.on('close',code=>{if(code!==0)return finish(new ExtractionError(422,'Document could not be safely extracted.'));try{const d=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(typeof d.text!=='string'||!d.text.trim()||d.text.length>60000)throw Error();finish(null,d);}catch{finish(new ExtractionError(422,'No usable text or document exceeds 60,000 characters.'));}});
  child.stdin.end(bytes);
 });
}
