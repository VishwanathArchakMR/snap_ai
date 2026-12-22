import {proposePlan} from '../llm-planner.mjs';
export async function assistant({req,path,json,bodyOf,user,accounts,now,session,access,env,fetchImpl,work}){
      if(path?.startsWith('/api/v1/assistant/')){
        if(!user)return json(403,{error:'Sign in to a persistent account first.'});
        const action=path.slice('/api/v1/assistant/'.length);
        if(req.method==='GET'&&action==='workspace')return json(200,accounts.assistant.snapshot(user.id));
        if(req.method!=='POST')return json(404,{error:'Not found.'});
        const body=await bodyOf(8192);
        const current=now(),times=(session.value.assistantWrites||[]).filter(x=>x>current-60000);
        if(times.length>=30)return json(429,{error:'Assistant request limit reached.'});
        times.push(current);session.value.assistantWrites=times;
        if(action==='plan'){
          if(body.mode!==undefined&&!['local','cloud'].includes(body.mode))return json(400,{error:'Invalid planner mode.'});
          const revision=(session.value.planRevision||0)+1;
          session.value.planRevision=revision;session.value.pendingPlan=null;
          let plan;
          if(body.mode==='cloud'){
            if(body.consent!==true)return json(400,{error:'Consent is required to send the goal to the AI planner.'});
            if(work.busy)return json(429,{error:'An analysis is already running.'});
            if(!access.charge(user?.id||'guest'))return json(429,{error:'Hourly analysis limit reached.'});
            work.busy=true;
            try{plan=await proposePlan(body.goal,{env,fetchImpl,now});}finally{work.busy=false;}
          }else plan=accounts.assistant.plan(body.goal);
          if(!access.session(req.headers.cookie))return json(401,{error:'Session expired.'});
          if(session.value.planRevision!==revision)return json(409,{error:'Plan replaced or cancelled.'});
          session.value.pendingPlan={...plan,expires:now()+5*60000};
          return json(200,plan);
        }
        if(action==='execute'){
          const plan=session.value.pendingPlan;
          if(body.approve!==true)return json(400,{error:'Explicit approval is required.'});
          if(!plan||plan.id!==body.id||plan.expires<=current)return json(409,{error:'Plan expired or replaced. Create a new plan.'});
          const receipt=accounts.assistant.execute(user.id,plan);
          session.value.pendingPlan=null;
          return json(200,receipt);
        }
        if(action==='cancel'){session.value.planRevision=(session.value.planRevision||0)+1;session.value.pendingPlan=null;return json(200,{cancelled:true});}
        if(['edit-note','edit-task','schedule-task','pin-note','bulk-complete','complete-task','delete-task','delete-note','clear-receipts'].includes(action))return json(200,accounts.assistant.change(user.id,action,body));
        return json(404,{error:'Not found.'});
      }
  return json(404,{error:'Not found.'});
}
