import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {analyze,InputError,MAX_BYTES} from './src/analysis/vision.mjs';

const assets=new Map([['/',['index.html','text/html; charset=utf-8']],['/app.js',['app.js','text/javascript; charset=utf-8']],['/style.css',['style.css','text/css; charset=utf-8']]]);
const root=new URL('../../apps/snap-ai-web/mvp/',import.meta.url);
export function createServer({env=process.env,fetchImpl=fetch}={}) {
  let busy=false;
  return http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' blob: data:; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'");
    const json=(status,payload)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(payload));};
    const host=req.headers.host||'';
    if(!/^(?:127\.0\.0\.1|localhost)(?::\d{1,5})?$/.test(host)) return json(403,{error:'Local host required.'});
    const path=req.url?.split('?')[0];
    if(req.method==='GET'&&path==='/health') return json(200,{status:'ok',visionConfigured:!!(env.OPENAI_API_KEY&&env.SNAP_VISION_MODEL)});
    if(req.method==='GET'&&assets.has(path)){
      try{const [file,type]=assets.get(path);const data=await readFile(new URL(file,root));res.writeHead(200,{'Content-Type':type});res.end(data);}catch{json(500,{error:'UI unavailable.'});}return;
    }
    if(req.method!=='POST'||path!=='/api/v1/analyze') return json(404,{error:'Not found.'});
    if(req.headers.origin&&req.headers.origin!==('http://'+req.headers.host)) return json(403,{error:'Cross-origin request rejected.'});
    if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')) return json(415,{error:'JSON required.'});
    if(busy) return json(429,{error:'An analysis is already running.'});
    busy=true;
    try{
      const chunks=[];let length=0;const limit=Math.ceil(MAX_BYTES/3)*4+4096;
      for await(const chunk of req){length+=chunk.length;if(length>limit){json(413,{error:'Request too large.'});req.resume();return;}chunks.push(chunk);}
      let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new InputError('Invalid JSON.');}
      if(!body||typeof body!=='object'||Array.isArray(body)) throw new InputError('Invalid request.');
      json(200,await analyze(body,{env,fetchImpl}));
    }catch(e){if(!res.headersSent)json(e instanceof InputError?400:502,{error:e instanceof InputError?e.message:'Analysis unavailable. Try again.'});}
    finally{busy=false;}
  });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT||8002);
  createServer().listen(port,'127.0.0.1',()=>console.log('Snap AI local pilot: http://127.0.0.1:'+port));
}
