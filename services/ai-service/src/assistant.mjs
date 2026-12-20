import {randomBytes} from 'node:crypto';
import {recommend} from './recommendations.mjs';
import {makePlan,validateSteps} from './plan-schema.mjs';
import {calculate} from './calculator.mjs';
const id=()=>randomBytes(16).toString('hex');
export function createAssistant({read,write,fail,now=Date.now}){
 const user=(s,u)=>s.users.find(x=>x.id===u)||fail(404,'Account not found.');
 const get=(s,u)=>user(s,u).assistant||{notes:[],tasks:[],receipts:[]};
 const clean=(x,max,label)=>{if(typeof x!=='string'||!x.trim()||x.length>max)fail(400,label+' must be 1–'+max+' characters.');return x.trim();};
 const mutate=(u,fn)=>{const s=structuredClone(read()),x=user(s,u);x.assistant=get(s,u);const result=fn(x.assistant);write(s);return structuredClone(result);};
 const stamp=()=>new Date(now()).toISOString();
 // Deliberately finite local commands. No model-produced shell, URL, or file access.
 function plan(goal){
  goal=clean(goal,1000,'Goal');
  let steps;
  const note=/^(?:save note|note)\s*:\s*([\s\S]+)$/i.exec(goal);
  const task=/^(?:create tasks|tasks|checklist)\s*:\s*([\s\S]+)$/i.exec(goal);
  const guide=/^(?:find guide|guide|search guides)\s*:\s*([\s\S]+)$/i.exec(goal);
  const search=/^(?:search workspace|find notes|find tasks)\s*:\s*([\s\S]+)$/i.exec(goal);
  const math=/^(?:calculate|calculator)\s*:\s*([\s\S]+)$/i.exec(goal);
  const count=/^(?:count words|word count)\s*:\s*([\s\S]+)$/i.exec(goal);
  if(/^task summary$/i.test(goal))steps=[{tool:'task_summary',text:'all'}];
  else if(note)steps=[{tool:'save_note',text:clean(note[1],900,'Note')}];
  else if(task){const items=task[1].split(/\r?\n|;/).map(x=>x.trim()).filter(Boolean);if(items.length<1||items.length>8)fail(400,'Provide 1–8 tasks separated by semicolons or newlines.');steps=items.map(x=>({tool:'create_task',text:clean(x,200,'Task')}));}
  else if(guide)steps=[{tool:'search_guides',text:clean(guide[1],900,'Query')}];
  else if(search)steps=[{tool:'search_workspace',text:clean(search[1],200,'Query')}];
  else if(math)steps=[{tool:'calculate',text:clean(math[1],200,'Expression')}];
  else if(count)steps=[{tool:'count_words',text:clean(count[1],900,'Text')}];
  else fail(400,'Supported commands: Note: ..., Tasks: first; second, Guide: ..., Word count: ..., Search workspace: ...');
  return makePlan(goal,steps,fail,now);
 }
 function execute(u,plan){
  const old=get(read(),u).receipts.find(x=>x.id===plan.id);
  if(old)return structuredClone(old);
  const steps=validateSteps(plan.steps,fail);
  return mutate(u,d=>{
   if(d.notes.length+steps.filter(x=>x.tool==='save_note').length>50||d.tasks.length+steps.filter(x=>x.tool==='create_task').length>100)fail(409,'Workspace limit reached. Delete old entries.');
   const results=[];
   for(const [index,step] of steps.entries()){
    if(step.dependsOn.some(i=>results[i].status!=='completed')){results.push({step:index,tool:step.tool,status:'skipped',evidence:{reason:'Required earlier step did not complete.'}});continue;}
    const run=()=>{
    if(step.tool==='save_note'){const entry={id:id(),text:step.text,createdAt:stamp()};d.notes.push(entry);return {tool:step.tool,status:'completed',evidence:entry};}
    if(step.tool==='create_task'){const entry={id:id(),text:step.text,done:false,createdAt:stamp()};d.tasks.push(entry);return {tool:step.tool,status:'completed',evidence:entry};}
    if(step.tool==='search_guides'){const found=recommend(step.text,user(read(),u).preferences||{categories:[]});return {tool:step.tool,status:found.results.length?'completed':'no_match',evidence:{results:found.results.map(x=>({id:x.id,title:x.title,evidence:x.evidence,actions:x.actions,source:x.source})),notice:found.notice}};}
    if(step.tool==='search_workspace'){const terms=step.text.toLowerCase().split(/\s+/u);const match=x=>terms.every(t=>x.text.toLowerCase().includes(t));const notes=d.notes.filter(match).slice(0,10),tasks=d.tasks.filter(match).slice(0,10);return {tool:step.tool,status:notes.length||tasks.length?'completed':'no_match',evidence:{notes,tasks}};}
    if(step.tool==='task_summary'){const today=stamp().slice(0,10),open=d.tasks.filter(t=>!t.done);return {tool:step.tool,status:'completed',evidence:{total:d.tasks.length,completed:d.tasks.length-open.length,open:open.length,overdue:open.filter(t=>t.dueDate&&t.dueDate<today).length,dueToday:open.filter(t=>t.dueDate===today).length,highPriority:open.filter(t=>t.priority==='high').length,asOfUTC:today}};}
    if(step.tool==='calculate'){try{return {tool:step.tool,status:'completed',evidence:{expression:step.text,result:calculate(step.text)}};}catch(e){return {tool:step.tool,status:'failed',evidence:{reason:e.message}};}}
    if(step.tool==='count_words'){return {tool:step.tool,status:'completed',evidence:{words:step.text.trim().split(/\s+/u).length,characters:[...step.text].length}};}
    fail(400,'Unknown tool.');
    };
    results.push({step:index,...run()});
   }
   const receipt={id:plan.id,goal:plan.goal,results,completedAt:stamp(),source:plan.source||'local'};d.receipts.unshift(receipt);d.receipts=d.receipts.slice(0,20);return receipt;
  });
 }
 function snapshot(u){const d=structuredClone(get(read(),u));d.notes.sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||b.createdAt.localeCompare(a.createdAt));return d;}
 function change(u,action,b){
  return mutate(u,d=>{
   if(action==='edit-note'||action==='edit-task'){
    const key=action==='edit-note'?'notes':'tasks',entry=d[key].find(x=>x.id===b.id);if(!entry)fail(404,'Entry not found.');
    entry.text=clean(b.text,key==='notes'?900:200,key==='notes'?'Note':'Task');entry.updatedAt=stamp();
    d.receipts=d.receipts.filter(x=>!x.results.some(y=>y.evidence?.id===b.id||y.evidence?.notes?.some(n=>n.id===b.id)||y.evidence?.tasks?.some(t=>t.id===b.id)));
   }else if(action==='pin-note'){
    const n=d.notes.find(x=>x.id===b.id);if(!n)fail(404,'Note not found.');if(typeof b.pinned!=='boolean')fail(400,'Choose pin state.');n.pinned=b.pinned;
   }else if(action==='schedule-task'){
    const t=d.tasks.find(x=>x.id===b.id);if(!t)fail(404,'Task not found.');
    if(!['low','normal','high'].includes(b.priority))fail(400,'Choose a valid priority.');
    if(b.dueDate!==null){if(typeof b.dueDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(b.dueDate))fail(400,'Use YYYY-MM-DD or null.');const date=new Date(b.dueDate+'T00:00:00Z');if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==b.dueDate)fail(400,'Invalid due date.');}
    t.priority=b.priority;t.dueDate=b.dueDate;t.updatedAt=stamp();
   }else if(action==='bulk-complete'){
    if(!Array.isArray(b.ids)||b.ids.length<1||b.ids.length>20||new Set(b.ids).size!==b.ids.length||b.ids.some(id=>typeof id!=='string')||typeof b.done!=='boolean')fail(400,'Select 1–20 distinct tasks and completion state.');
    const tasks=b.ids.map(id=>d.tasks.find(t=>t.id===id));if(tasks.some(t=>!t))fail(404,'Task not found. No changes saved.');for(const t of tasks)t.done=b.done;
   }else if(action==='complete-task'){const t=d.tasks.find(x=>x.id===b.id);if(!t)fail(404,'Task not found.');if(typeof b.done!=='boolean')fail(400,'Choose task completion state.');t.done=b.done;}
   else if(action==='delete-task'||action==='delete-note'){const key=action==='delete-task'?'tasks':'notes';if(!d[key].some(x=>x.id===b.id))fail(404,'Entry not found.');d[key]=d[key].filter(x=>x.id!==b.id);d.receipts=d.receipts.filter(x=>!x.results.some(y=>y.evidence?.id===b.id||y.evidence?.notes?.some(n=>n.id===b.id)||y.evidence?.tasks?.some(t=>t.id===b.id)));}
   else if(action==='clear-receipts')d.receipts=[];
   else fail(404,'Unknown action.');
   return d;
  });
 }
 return {plan,execute,snapshot,change};
}
