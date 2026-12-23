import {createHash} from 'node:crypto';
import {MAX_BYTES,inspectImage} from '../analysis/vision.mjs';
import {reply} from '../chat.mjs';
import {selectProvider,providerConsent,providerCapabilities} from '../providers.mjs';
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
          accounts.removeAccount(user.id);await access.logoutUser(user.id);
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
          await bodyOf(2048);if(work.busyFor(user.id))return json(409,{error:'Wait for active analysis to finish.'});
          accounts.remove(user.id,cid);return json(200,{deleted:true});
        }
        if(req.method==='POST'&&action==='message'){
          const body=await bodyOf(Math.ceil(MAX_BYTES/3)*4+16384),conversation=accounts.get(user.id,cid);
          const key=body.requestId;
          let fingerprint;
          if(key!==undefined){
            if(typeof key!=='string'||!/^[a-zA-Z0-9_-]{16,64}$/.test(key))return json(400,{error:'Invalid request ID.'});
            if(typeof body.message!=='string'||!body.message.trim()||body.message.length>2000)return json(400,{error:'Message must contain 1–2000 characters.'});
            const provider=selectProvider(body.provider);providerConsent(provider,body.consent,body.consentProvider);
            if(body.image!==undefined)inspectImage(body.image);
            fingerprint=createHash('sha256').update(JSON.stringify([body.message.trim(),provider,body.image??null])).digest('hex');
            const previous=accounts.chatRequest(user.id,cid,key,fingerprint);
            if(previous)return json(200,previous);
            if(!providerCapabilities(env).some(p=>p.id===provider&&(body.image===undefined?p.chat:p.vision)))return json(503,{error:'Selected AI provider or model is not configured. No request sent.'});
          }
          if(conversation.messages.length>=40)return json(409,{error:'Conversation full. Start a new one.'});
          const release=work.acquire(user.id,'chat');
          try{
            if(key!==undefined)accounts.claimChat(user.id,cid,key,fingerprint);
            const answer=await reply({message:body.message,messages:conversation.messages,consent:body.consent,evidence:conversation.evidence,image:body.image,provider:body.provider,consentProvider:body.consentProvider},{env,fetchImpl});
            if(!await access.validate(req.headers.cookie))return json(401,{error:'Session expired; reply not saved.'});
            return json(200,accounts.append(user.id,cid,body.message.trim()+(body.image!==undefined?'\n[Image attached to this turn; image bytes not retained.]':''),answer,selectProvider(body.provider),key));
          }finally{release();}
        }
        return json(404,{error:'Not found.'});
      }
  return json(404,{error:'Not found.'});
}
