import {randomBytes} from 'node:crypto';
export const TOOL_LIMITS=Object.freeze({save_note:900,create_task:200,search_guides:900,count_words:900,search_workspace:200,calculate:200,task_summary:20});
export function validateSteps(value,fail){
 if(!Array.isArray(value)||value.length<1||value.length>8)fail(400,'A plan must contain 1–8 steps.');
 return value.map((step,i)=>{
  if(!step||typeof step!=='object'||Array.isArray(step)||!Object.hasOwn(TOOL_LIMITS,step.tool)||Object.keys(step).some(k=>!['tool','text','dependsOn'].includes(k)))fail(400,'Unsupported tool or step field.');
  if(typeof step.text!=='string'||!step.text.trim()||step.text.length>TOOL_LIMITS[step.tool])fail(400,'Invalid tool input.');
  const dependsOn=step.dependsOn??[];
  if(!Array.isArray(dependsOn)||dependsOn.length>i||new Set(dependsOn).size!==dependsOn.length||dependsOn.some(n=>!Number.isInteger(n)||n<0||n>=i))fail(400,'Dependencies must refer to distinct earlier steps.');
  return {tool:step.tool,text:step.text.trim(),dependsOn:[...dependsOn]};
 });
}
export function makePlan(goal,steps,fail,now=Date.now,source='local'){
 if(typeof goal!=='string'||!goal.trim()||goal.length>1000)fail(400,'Goal must contain 1–1000 characters.');
 return {id:randomBytes(16).toString('hex'),goal:goal.trim(),steps:validateSteps(steps,fail),createdAt:new Date(now()).toISOString(),source};
}
