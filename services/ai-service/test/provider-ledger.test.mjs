import test from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createStore} from '../src/accounts.mjs';import {createUsageMetrics} from '../src/provider-usage.mjs';
test('provider token and estimated-cost totals persist, without storing payload or identities',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'snap-provider-ledger-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const key='ab'.repeat(32),env={SNAP_MODEL_PRICES_JSON:JSON.stringify([{provider:'openai',model:'mock',inputMicroUsdPerMillion:1000000,outputMicroUsdPerMillion:2000000}])};
 let time=Date.parse('2026-12-22T00:00:00Z');let db=createStore({dir,storage:'sqlite-partitioned',key,now:()=>time});
 const metrics=createUsageMetrics(env,db.providerLedger.record);metrics.record('openai','mock',{usage:{input_tokens:1000,output_tokens:500},private:'never persisted'});metrics.record('gemini','unknown',{});db.close();
 db=createStore({dir,storage:'sqlite-partitioned',key,now:()=>time});try{const v=db.providerLedger.snapshot();assert.equal(v.month,'2026-12');assert.equal(v.providers.openai.estimatedMicroUsd,2000);assert.equal(v.providers.gemini.unknownUsage,1);assert.ok(!JSON.stringify(v).includes('never persisted'));time=Date.parse('2027-01-01T00:00:00Z');assert.equal(db.providerLedger.snapshot().providers.openai.responses,0);}finally{db.close();}
});
