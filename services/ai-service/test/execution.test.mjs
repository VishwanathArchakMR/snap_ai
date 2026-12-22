import test from 'node:test';import assert from 'node:assert/strict';
import {createExecution,executionLimit} from '../src/execution.mjs';
import {createWriteLimits} from '../src/write-limits.mjs';
test('bounded leases isolate principals, release once, and charge only admitted work',()=>{
 let charges=0;const work=createExecution({limit:2,charge:()=>{charges++;return true;}});
 const a=work.acquire('alice','chat');assert.throws(()=>work.acquire('alice','vision'),e=>e.status===429);
 const b=work.acquire('bob','vision');assert.throws(()=>work.acquire('guest','chat'),e=>e.status===429);
 assert.equal(charges,2);a();a();assert.equal(work.snapshot().active,1);
 const c=work.acquire('guest','planner');b();c();assert.equal(work.busy,false);
 assert.equal(work.snapshot().classes.chat.finished,1);assert.equal(work.snapshot().classes.chat.rejected,1);
 assert.ok(!JSON.stringify(work.snapshot()).includes('alice'));
 assert.throws(()=>createExecution({charge:()=>false}).acquire('alice','chat'),e=>e.status===429);
 assert.throws(()=>executionLimit({SNAP_WORK_CONCURRENCY:'5'}));
});
test('account write buckets do not reset when sessions rotate, and expire at the window boundary',()=>{
 let time=1000;const w=createWriteLimits({now:()=>time,limit:2});
 assert.equal(w.allow('library','alice'),true);assert.equal(w.allow('library','alice'),true);assert.equal(w.allow('library','alice'),false);
 assert.equal(w.allow('library','bob'),true);assert.equal(w.allow('learning','alice'),true);time+=60000;assert.equal(w.allow('library','alice'),true);
});
