import test from 'node:test';import assert from 'node:assert/strict';
import {createProviderGuard,checkUsageBudget,costLimits} from '../src/provider-guard.mjs';
import {createStore} from '../src/accounts.mjs';
test('provider circuit opens on transient failures, probes once, isolates providers and recovers',()=>{
 let time=1000;const guard=createProviderGuard({now:()=>time});
 for(let i=0;i<3;i++)guard.begin('openai')('transient');
 assert.throws(()=>guard.begin('openai'),e=>e.status===503);guard.begin('gemini')('success');
 time+=60000;const probe=guard.begin('openai');assert.throws(()=>guard.begin('openai'),e=>e.status===503);time+=50;probe('success');assert.equal(guard.snapshot().openai.available,true);assert.equal(guard.snapshot().openai.latencyMs,50);
});
test('monthly account estimates are isolated, deleted with account, global totals retained',()=>{
 const db=createStore(),a=db.register('alice','test-password-123456'),b=db.register('bobby','test-password-123456');
 db.providerLedger.record('openai',{responses:1,unknownUsage:0,inputTokens:1,outputTokens:1,estimatedMicroUsd:100,unpriced:0},a.id);
 assert.equal(db.providerLedger.snapshot(a.id).providers.openai.estimatedMicroUsd,100);assert.equal(db.providerLedger.snapshot(b.id).providers.openai.estimatedMicroUsd,0);
 assert.throws(()=>checkUsageBudget(db.providerLedger.snapshot(a.id),100,{}),e=>e.status===429);assert.throws(()=>checkUsageBudget(db.providerLedger.snapshot(b.id),100,null),e=>e.status===503);
 db.removeAccount(a.id);assert.equal(db.providerLedger.snapshot(a.id).providers.openai.responses,0);assert.equal(db.providerLedger.snapshot().providers.openai.responses,1);
 assert.deepEqual(costLimits({SNAP_MONTHLY_BUDGET_MICRO_USD:'1000'}),{global:1000,account:null});assert.throws(()=>costLimits({SNAP_MONTHLY_BUDGET_MICRO_USD:'-1'}));
});
