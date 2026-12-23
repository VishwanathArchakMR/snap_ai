import { NextRequest } from 'next/server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const backend='http://127.0.0.1:8002';
const MAX=7*1024*1024;
const allowed=/^(?:health|api\/v1\/(?:session|login|logout|history(?:\/clear)?|analyze|preferences|recommendations|wellness\/(?:journal|save|delete|goal|clear)|learning\/(?:cards|add|delete|due|review|stats|from-source|edit)|library\/(?:list|add|from-analysis|get|delete|search|answer|update|export|extract|save-extraction)|hub\/(?:overview|route)|progress\/(?:goals|create|check-in|delete)|assistant\/(?:workspace|plan|execute|cancel|edit-note|edit-task|schedule-task|pin-note|bulk-complete|complete-task|delete-task|delete-note|clear-receipts)|community\/(?:settings|snapshot|post|like|delete-post|message|delete-message|block|unblock|report|read)|knowledge\/[a-z0-9-]+|account\/(?:login|register|delete|password|export|recover|recovery-code|operations|usage)|conversations(?:\/from-analysis|\/[a-f0-9]{32}(?:\/(?:message|delete|rename))?)?))$/;
function error(status:number,message:string){return Response.json({error:message},{status,headers:{'Cache-Control':'no-store'}});}
async function forward(req:NextRequest,{params}:{params:Promise<{path:string[]}>}){
 const host=req.headers.get('host')||'',origin=req.headers.get('origin'),path=(await params).path.join('/');
 const local=/^(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/.test(host);
 const configured=process.env.SNAP_WEB_HTTPS_ORIGIN;
 let secure=false,expected='http://'+host;
 if(configured){
   let url:URL;
   try{url=new URL(configured);if(url.protocol!=='https:'||url.origin!==configured||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error();}catch{return error(503,'Invalid configured HTTPS origin.');}
   // The internal health probe carries no account cookie and cannot forward one.
   if(local&&path==='health'&&req.method==='GET'&&!req.headers.get('cookie')&&!origin){secure=false;}
   else{
     if(host!==url.host)return error(403,'Configured HTTPS host required.');
     secure=true;expected=url.origin;
     if(req.method==='POST'&&origin!==expected)return error(403,'HTTPS requests require the configured Origin.');
   }
 }else if(!local)return error(403,'Local host required.');
 if((origin&&origin!==expected)||req.headers.get('sec-fetch-site')==='cross-site')return error(403,'Cross-origin request rejected.');
 if(!allowed.test(path))return error(404,'Unknown endpoint.');
 const headers=new Headers({'Accept':'application/json'});
 const cookie=req.headers.get('cookie');if(cookie)headers.set('Cookie',cookie);
 let body:Buffer|undefined;
 if(req.method==='POST'){
   if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))return error(415,'JSON required.');
   if(Number(req.headers.get('content-length'))>MAX)return error(413,'Request too large.');
   const reader=req.body?.getReader();const chunks:Uint8Array[]=[];let size=0;
   if(reader){try{while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.length;if(size>MAX){await reader.cancel();return error(413,'Request too large.');}chunks.push(chunk.value);}}catch{return error(400,'Invalid request body.');}}
   body=Buffer.concat(chunks);headers.set('Content-Type','application/json');
 }
 try{
   const response=await fetch(backend+'/'+path,{method:req.method,headers,body:body?new Uint8Array(body):undefined,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(45000)});
   const out=new Headers({'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
   const requestId=response.headers.get('X-Request-Id');if(requestId&&/^[a-f0-9]{24}$/.test(requestId))out.set('X-Request-Id',requestId);
   for(const value of response.headers.getSetCookie())out.append('Set-Cookie',secure&&!/;\s*secure(?:;|$)/i.test(value)?value+'; Secure':value);
   return new Response(response.body,{status:response.status,headers:out});
 }catch{return error(502,'Local Snap AI backend unavailable. Start it on port 8002.');}
}
export const GET=forward;
export const POST=forward;
