export async function progress({writes,req,path,json,bodyOf,user,accounts,now,session}){
      if(path?.startsWith('/api/v1/progress/')){
        if(!user)return json(403,{error:'Sign in to save private goals.'});
        const action=path.slice('/api/v1/progress/'.length);
        if(req.method==='GET'&&action==='goals')return json(200,accounts.progress.snapshot(user.id));
        if(req.method!=='POST'||!['create','check-in','delete'].includes(action))return json(404,{error:'Not found.'});
        const body=await bodyOf(4096);
        const current=now();
        if(!await writes.allow('progress',user.id,req.headers.cookie))return json(429,{error:'Progress request limit reached.'});
        return json(200,accounts.progress.change(user.id,action,body));
      }
  return json(404,{error:'Not found.'});
}
