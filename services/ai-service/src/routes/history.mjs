export async function history({req,path,json,bodyOf,session,access,res}){
      if(req.method==='GET'&&path==='/api/v1/history')return json(200,{items:session.value.history});
      if(req.method==='POST'&&path==='/api/v1/logout'){
        await bodyOf(2048);await access.logout(session.id);
        res.setHeader('Set-Cookie','snap_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
        return json(200,{authenticated:false});
      }
      if(req.method==='POST'&&path==='/api/v1/history/clear'){
        await bodyOf(2048);session.value.history=[];session.value.latestAnalysis=null;return json(200,{items:[]});
      }
  return json(404,{error:'Not found.'});
}
