import {randomBytes} from 'node:crypto';
import {analyze,MAX_BYTES} from '../analysis/vision.mjs';
export async function vision({req,path,json,bodyOf,user,access,session,env,fetchImpl,now,work}){
      if(req.method!=='POST'||path!=='/api/v1/analyze')return json(404,{error:'Not found.'});
      if(work.busy)return json(429,{error:'An analysis is already running.'});
      if(!access.charge(user?.id||'guest'))return json(429,{error:'Hourly analysis limit reached.'});
      work.busy=true;
      try{
        const body=await bodyOf(Math.ceil(MAX_BYTES/3)*4+4096);
        const result=await analyze(body,{env,fetchImpl});
        if(access.session(req.headers.cookie)){
          result.evidenceId=randomBytes(16).toString('hex');
          session.value.latestAnalysis={id:result.evidenceId,evidence:{mode:result.mode,metadata:result.metadata,answer:result.answer?.slice(0,8000)??null,notice:result.notice,...(result.provider?{provider:result.provider,model:result.model}:{}),question:typeof body.question==='string'?body.question.slice(0,500):'',at:new Date(now()).toISOString()}};
        }
        if(body.remember===true&&access.session(req.headers.cookie))access.remember(session.value,result,body.question||'');
        return json(200,result);
      }finally{work.busy=false;}
  return json(404,{error:'Not found.'});
}
