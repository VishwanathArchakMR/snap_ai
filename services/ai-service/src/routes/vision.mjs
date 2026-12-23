import {randomBytes} from 'node:crypto';
import {analyze,MAX_BYTES} from '../analysis/vision.mjs';
export async function vision({req,path,json,bodyOf,user,access,session,env,fetchImpl,now,work}){
      if(req.method!=='POST'||path!=='/api/v1/analyze')return json(404,{error:'Not found.'});
      const body=await bodyOf(Math.ceil(MAX_BYTES/3)*4+4096);
      const release=work.acquire(user?.id||'guest','vision');
      try{
        const result=await analyze(body,{env,fetchImpl});
        if(!await access.validate(req.headers.cookie))return json(401,{error:'Session expired; analysis not saved.'});
        if(await access.validate(req.headers.cookie)){
          result.evidenceId=randomBytes(16).toString('hex');
          session.value.latestAnalysis={id:result.evidenceId,evidence:{mode:result.mode,metadata:result.metadata,answer:result.answer?.slice(0,8000)??null,notice:result.notice,...(result.provider?{provider:result.provider,model:result.model}:{}),question:typeof body.question==='string'?body.question.slice(0,500):'',at:new Date(now()).toISOString()}};
        }
        if(body.remember===true&&await access.validate(req.headers.cookie))access.remember(session.value,result,body.question||'');
        return json(200,result);
      }finally{release();}
  return json(404,{error:'Not found.'});
}
