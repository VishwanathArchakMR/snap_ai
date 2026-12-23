export async function account({req,path,json,bodyOf,user,accounts,access,res,work}){
      if(req.method==='GET'&&path==='/api/v1/account/usage'){
        if(!user)return json(403,{error:'Sign in to a persistent account first.'});
        return json(200,accounts.providerLedger.snapshot(user.id));
      }
      if(req.method==='GET'&&path==='/api/v1/account/operations'){
        if(!user)return json(403,{error:'Sign in to a persistent account first.'});
        return json(200,{windowMinutes:60,operations:accounts.executionLedger.recent(user.id),notice:'Settled means execution ended, not that it succeeded. Interrupted work is never replayed automatically. Admission counts are not provider billing.'});
      }
      if(req.method==='POST'&&['/api/v1/account/password','/api/v1/account/export','/api/v1/account/recovery-code'].includes(path)){
        if(!user)return json(403,{error:'Sign in to a persistent account first.'});
        const body=await bodyOf(4096);
        if(!access.allowed())return json(429,{error:'Too many authentication attempts.'});
        if(!accounts.authenticate(user.username,body.password)){access.reject();return json(401,{error:'Invalid password.'});}
        if(path.endsWith('/recovery-code')){
          if(body.confirm!==true)return json(400,{error:'Confirm replacing your recovery code.'});
          return json(200,accounts.createRecovery(user.id));
        }
        if(path.endsWith('/export')){
          if(body.confirm!==true)return json(400,{error:'Confirm exporting an unencrypted account copy.'});
          return json(200,accounts.exportAccount(user.id));
        }
        if(work.busy)return json(409,{error:'Wait for active analysis to finish.'});
        if(body.password===body.newPassword)return json(400,{error:'Choose a different password.'});
        accounts.changePassword(user.id,body.newPassword);await access.logoutUser(user.id);
        res.setHeader('Set-Cookie','snap_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
        return json(200,{changed:true});
      }
  return json(404,{error:'Not found.'});
}
