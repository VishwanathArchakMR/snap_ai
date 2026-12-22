export async function wellness({req,path,json,bodyOf,user,accounts,env,now,session}){
      if(path?.startsWith('/api/v1/wellness/')){
        if(env.SNAP_DISABLE_WELLNESS==='1')return json(503,{error:'Wellness is temporarily disabled by the operator.'});
        if(!user)return json(403,{error:'Sign in to use your private wellness journal.'});
        const action=path.slice('/api/v1/wellness/'.length);
        if(req.method==='GET'&&action==='journal')return json(200,accounts.wellness.snapshot(user.id));
        if(req.method!=='POST'||!['save','delete','goal','clear'].includes(action))return json(404,{error:'Not found.'});
        const body=await bodyOf(8192);
        const current=now(),times=(session.value.wellnessWrites||[]).filter(t=>t>current-60000);
        if(times.length>=30)return json(429,{error:'Wellness request limit reached.'});
        times.push(current);session.value.wellnessWrites=times;
        return json(200,accounts.wellness.change(user.id,action,body));
      }
  return json(404,{error:'Not found.'});
}
