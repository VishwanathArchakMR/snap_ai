import {randomBytes} from 'node:crypto';
import {performance} from 'node:perf_hooks';
function routeGroup(path){
 if(path==='/health'||path==='/ready'||path==='/metrics')return path.slice(1);
 if(path==='/'||path==='/app.js'||path==='/style.css')return 'assets';
 if(/^\/api\/v1\/(?:login|logout|session|account\/)/.test(path))return 'access';
 if(path==='/api/v1/analyze')return 'vision';
 if(path?.startsWith('/api/v1/wellness/'))return 'wellness';
 if(path?.startsWith('/api/v1/learning/'))return 'learning';
 if(path?.startsWith('/api/v1/library/'))return 'library';
 if(path?.startsWith('/api/v1/hub/'))return 'hub';
 if(path?.startsWith('/api/v1/progress/'))return 'progress';
 if(path?.startsWith('/api/v1/assistant/'))return 'assistant';
 if(path?.startsWith('/api/v1/conversations'))return 'conversation';
 if(path?.startsWith('/api/v1/community/'))return 'community';
 if(path==='/api/v1/recommendations'||path?.startsWith('/api/v1/knowledge/'))return 'discovery';
 if(path?.startsWith('/api/v1/history')||path==='/api/v1/preferences')return 'local-data';
 return 'other';
}
export function telemetry({log=false,write=line=>console.log(line)}={}){
 const started=Date.now(),groups=Object.create(null);
 let active=0,aborted=0;
 function attach(req,res){
  const requestId=randomBytes(12).toString('hex'),group=routeGroup(req.url?.split('?')[0]),start=performance.now();
  const method=['GET','POST','HEAD'].includes(req.method)?req.method:'OTHER';
  res.setHeader('X-Request-Id',requestId);active++;
  let done=false;
  const finish=(closed)=>{
   if(done)return;done=true;active--;
   const status=closed?499:res.statusCode,durationMs=Math.round(performance.now()-start);
   if(closed)aborted++;
   const k=group+':'+Math.floor(status/100)+'xx',v=groups[k]||={count:0,totalMs:0,maxMs:0};
   v.count++;v.totalMs+=durationMs;v.maxMs=Math.max(v.maxMs,durationMs);
   if(log&&group!=='health'&&group!=='ready'&&group!=='metrics'){
    try{write(JSON.stringify({event:'http_request',requestId,group,method,status,durationMs}));}catch{}
   }
  };
  res.once('finish',()=>finish(false));res.once('close',()=>finish(!res.writableFinished));
 }
 return {attach,snapshot:()=>({uptimeSeconds:Math.floor((Date.now()-started)/1000),activeRequests:active,abortedRequests:aborted,groups:structuredClone(groups)})};
}
