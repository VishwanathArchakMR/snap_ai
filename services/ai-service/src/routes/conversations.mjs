import {MAX_BYTES} from '../analysis/vision.mjs';
import {reply} from '../chat.mjs';
import {selectProvider} from '../providers.mjs';
export async function conversations({req,path,json,bodyOf,user,accounts,access,res,work,env,fetchImpl}){
      if(path?.startsWith('/api/v1/conversations')||path==='/api/v1/account/delete'){
        if(!user)return json(403,{error:'Sign in to a persistent local account first.'});
        if(req.method==='GET'&&path==='/api/v1/conversations')return json(200,{items:accounts.list(user.id)});
        if(req.method==='POST'&&path==='/api/v1/conversations'){
          const body=await bodyOf(4096);return json(201,accounts.createConversation(user.id,body.title));
        }
        if(req.method==='POST'&&path==='/api/v1/account/delete'){
          const body=await bodyOf(4096);
          if(work.busy)return json(409,{error:'Wait for active analysis to finish.'});
          if(!access.allowed())return json(429,{error:'Too many authentication attempts.'});
          if(!accounts.authenticate(user.username,body.password)){access.reject();return json(401,{error:'Invalid password.'});}
          accounts.removeAccount(user.id);access.logoutUser(user.id);
          res.setHeader('Set-Cookie','snap_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
          return json(200,{deleted:true});
        }
        const match=/^\/api\/v1\/conversations\/([a-f0-9]{32})(?:\/(message|delete|rename))?$/.exec(path);
        if(!match)return json(404,{error:'Not found.'});
        const [,cid,action]=match;
        if(req.method==='GET'&&!action)return json(200,accounts.get(user.id,cid));
        if(req.method==='POST'&&action==='rename'){
          const body=await bodyOf(2048);return json(200,accounts.renameConversation(user.id,cid,body.title));
        }
        if(req.method==='POST'&&action==='delete'){
          await bodyOf(2048);if(work.busy)return json(409,{error:'Wait for active analysis to finish.'});
          accounts.remove(user.id,cid);return json(200,{deleted:true});
        }
        if(req.method==='POST'&&action==='message'){
          if(work.busy)return json(429,{error:'An analysis is already running.'});
          work.busy=true;
          try{
            const body=await bodyOf(Math.ceil(MAX_BYTES/3)*4+16384),conversation=accounts.get(user.id,cid);
            if(conversation.messages.length>=40)return json(409,{error:'Conversation full. Start a new one.'});
            if(!access.session(req.headers.cookie))return json(401,{error:'Session expired.'});
            if(!access.charge(user?.id||'guest'))return json(429,{error:'Hourly analysis limit reached.'});
            const answer=await reply({message:body.message,messages:conversation.messages,consent:body.consent,evidence:conversation.evidence,image:body.image,provider:body.provider,consentProvider:body.consentProvider},{env,fetchImpl});
            if(!access.session(req.headers.cookie))return json(401,{error:'Session expired; reply not saved.'});
            return json(200,accounts.append(user.id,cid,body.message.trim()+(body.image!==undefined?'\n[Image attached to this turn; image bytes not retained.]':''),answer,selectProvider(body.provider)));
          }finally{work.busy=false;}
        }
        return json(404,{error:'Not found.'});
      }
  return json(404,{error:'Not found.'});
}
