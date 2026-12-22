export async function analysisImport({req,path,json,bodyOf,user,accounts,session}){
      if(path==='/api/v1/conversations/from-analysis'&&req.method==='POST'){
        if(!user)return json(403,{error:'Sign in to a persistent account first.'});
        const body=await bodyOf(4096);
        if(body.save!==true)return json(400,{error:'Explicit evidence saving consent required.'});
        const e=session.value.latestAnalysis;
        if(!e||body.evidenceId!==e.id)return json(404,{error:'Analysis evidence expired or replaced.'});
        return json(201,accounts.createConversation(user.id,body.title,e.evidence));
      }
  return json(404,{error:'Not found.'});
}
