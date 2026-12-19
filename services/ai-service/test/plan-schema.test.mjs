import test from 'node:test';import assert from 'node:assert/strict';
import {createStore} from '../src/accounts.mjs';
import {makePlan,validateSteps} from '../src/plan-schema.mjs';
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
test('ordered dependencies reject cycles, unknown tools, injected fields and invalid text',()=>{
 for(const steps of [[{tool:'shell',text:'x'}],[{tool:'save_note',text:'x',dependsOn:[0]}],[{tool:'save_note',text:'x',url:'https://example.com'}],[{tool:'create_task',text:'x'.repeat(201)}]])assert.throws(()=>validateSteps(steps,fail),e=>e.status===400);
});
test('execution skips dependents on no match and keeps independent actions',()=>{
 const a=createStore(),u=a.register('planner','password-test-123456').id;
 const p=makePlan('Dependency example',[{tool:'search_guides',text:'zzzzqqqqxxxx'},{tool:'create_task',text:'Dependent',dependsOn:[0]},{tool:'save_note',text:'Independent'}],fail);
 const r=a.assistant.execute(u,p);assert.deepEqual(r.results.map(x=>x.status),['no_match','skipped','completed']);assert.equal(a.assistant.snapshot(u).tasks.length,0);assert.equal(a.assistant.snapshot(u).notes.length,1);
});
