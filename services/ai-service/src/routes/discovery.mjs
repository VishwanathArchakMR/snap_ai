import {recommend,validatePreferences,getGuide} from '../recommendations.mjs';
export async function discovery({req,path,json,bodyOf,user,accounts}){
      if(path==='/api/v1/preferences'){
        if(!user)return json(403,{error:'Sign in to a persistent account to save preferences.'});
        if(req.method==='GET')return json(200,accounts.getPreferences(user.id));
        if(req.method==='POST'){
          const body=await bodyOf(2048);
          return json(200,accounts.setPreferences(user.id,validatePreferences(body)));
        }
      }
      if(req.method==='POST'&&path==='/api/v1/recommendations'){
        const body=await bodyOf(8192);
        return json(200,recommend(body.query,user?accounts.getPreferences(user.id):{categories:[]}));
      }
      if(req.method==='GET'&&path?.startsWith('/api/v1/knowledge/')){
        const id=path.slice('/api/v1/knowledge/'.length);
        return json(200,getGuide(id));
      }
  return json(404,{error:'Not found.'});
}
