export async function community({req,path,json,bodyOf,user,accounts,env,writes}){
      if(path?.startsWith('/api/v1/community/')){
        if(env.SNAP_DISABLE_COMMUNITY==='1')return json(503,{error:'Community is temporarily disabled by the operator.'});
        if(!user)return json(403,{error:'Sign in to a persistent account first.'});
        const action=path.slice('/api/v1/community/'.length);
        if(req.method==='GET'&&action==='settings')return json(200,accounts.social.settings(user.id));
        if(req.method==='GET'&&action==='snapshot')return json(200,accounts.social.snapshot(user.id));
        if(req.method==='POST'){
          const body=await bodyOf(8192);
          if(!await writes.allow('community',user.id,req.headers.cookie))return json(429,{error:'Community write limit reached.'});
          return json(200,action==='settings'?accounts.social.update(user.id,body):accounts.social.perform(user.id,action,body));
        }
        return json(404,{error:'Not found.'});
      }
  return json(404,{error:'Not found.'});
}
