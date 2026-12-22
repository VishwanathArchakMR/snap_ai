export async function community({req,path,json,bodyOf,user,accounts,env,now,socialWrites}){
      if(path?.startsWith('/api/v1/community/')){
        if(env.SNAP_DISABLE_COMMUNITY==='1')return json(503,{error:'Community is temporarily disabled by the operator.'});
        if(!user)return json(403,{error:'Sign in to a persistent account first.'});
        const action=path.slice('/api/v1/community/'.length);
        if(req.method==='GET'&&action==='settings')return json(200,accounts.social.settings(user.id));
        if(req.method==='GET'&&action==='snapshot')return json(200,accounts.social.snapshot(user.id));
        if(req.method==='POST'){
          const body=await bodyOf(8192);
          const current=now();
          for(const [key,times] of socialWrites)if(!times.some(t=>t>current-60000))socialWrites.delete(key);
          const times=(socialWrites.get(user.id)||[]).filter(t=>t>current-60000);
          if(times.length>=30)return json(429,{error:'Community write limit reached.'});
          times.push(current);socialWrites.set(user.id,times);
          return json(200,action==='settings'?accounts.social.update(user.id,body):accounts.social.perform(user.id,action,body));
        }
        return json(404,{error:'Not found.'});
      }
  return json(404,{error:'Not found.'});
}
