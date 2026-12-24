import {capabilities,routeIntent} from '../hub.mjs';
import {AccountError} from '../accounts.mjs';
export async function hub({req,path,json,bodyOf,user,accounts,env,providerHealth}){
      if(path==='/api/v1/hub/overview'&&req.method==='GET'){
        const caps=capabilities(env);
        if(!user)return json(200,{account:false,capabilities:caps,day:null,progress:null});
        const workspace=accounts.assistant.snapshot(user.id),progress=accounts.progress.snapshot(user.id);
        const open=workspace.tasks.filter(t=>!t.done),today=progress.today;
        return json(200,{account:true,capabilities:caps,day:{openTasks:open.length,dueToday:open.filter(t=>t.dueDate===today).length,overdue:open.filter(t=>t.dueDate&&t.dueDate<today).length,notes:workspace.notes.length,conversations:accounts.list(user.id).length},progress});
      }
      if(path==='/api/v1/hub/route'&&req.method==='POST'){
        const body=await bodyOf(4096);
        return json(200,routeIntent(body,env,(status,message)=>{throw new AccountError(status,message);},providerHealth?.()||{}));
      }
  return json(404,{error:'Not found.'});
}
