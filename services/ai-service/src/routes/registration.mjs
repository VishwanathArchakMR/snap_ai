import {AccountError} from '../accounts.mjs';
export async function registration({req,path,json,bodyOf,user,accounts,access,settings}){
      if(req.method==='POST'&&path==='/api/v1/account/register'){
        if(user)return json(409,{error:'Sign out before creating another account.'});
        const body=await bodyOf(4096);
        if(settings.mode==='closed-beta'&&!access.allowed())return json(429,{error:'Too many authentication attempts.'});
        let created;
        try{created=accounts.register(body.username,body.password,{requireInvite:settings.mode==='closed-beta',invite:body.invite});}
        catch(e){if(e instanceof AccountError&&e.status===403)access.reject();throw e;}
        return json(201,{user:created});
      }
  return json(404,{error:'Not found.'});
}
