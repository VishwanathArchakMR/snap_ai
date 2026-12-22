import test from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,rm} from 'node:fs/promises';import {join} from 'node:path';import {tmpdir} from 'node:os';
import {createStore} from '../src/accounts.mjs';import {createExecution} from '../src/execution.mjs';
const key='ab'.repeat(32),password='test-password-123456',limits={globalLimit:3,accountLimit:2};
for(const storage of ['sqlite','sqlite-partitioned'])test(storage+' durable admission, restart recovery and anonymized deletion',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'snap-ledger-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 let time=1000,db=createStore({dir,storage,key,now:()=>time});
 const a=db.register('alice',password).id,b=db.register('bobby',password).id;
 let ledger=db.executionLedger;const id=ledger.admit(a,'chat',limits);assert.ok(id);
 const finished=ledger.admit(a,'vision',limits);ledger.settle(finished);assert.equal(ledger.admit(a,'chat',limits),null);
 db.close();db=createStore({dir,storage,key,now:()=>time});ledger=db.executionLedger;
 try{
  assert.equal(ledger.recover(),1);assert.equal(ledger.recover(),0);
  assert.equal(ledger.recent(a).find(x=>x.id===id).status,'interrupted');
  assert.equal(ledger.admit(a,'chat',limits),null);
  assert.ok(ledger.admit(b,'document',limits));assert.equal(ledger.admit('guest','vision',limits),null);
  db.removeAccount(a);assert.equal(ledger.recent(a).length,0);assert.equal(ledger.snapshot().admitted,3);
  assert.equal(ledger.admit('guest','vision',limits),null);
  time+=3600000;assert.ok(ledger.admit('guest','vision',limits));assert.equal(ledger.snapshot().admitted,1);
 }finally{db.close();}
});
test('lease does not start work until durable admission succeeds and always releases on settlement failure',()=>{
 const work=createExecution({limit:1,ledger:{admit:()=>{throw Error('disk unavailable');},settle:()=>{}}});
 assert.throws(()=>work.acquire('alice','chat'),/disk unavailable/);assert.equal(work.busy,false);
 const second=createExecution({ledger:{admit:()=> 'one',settle:()=>{throw Error('disk unavailable');}}});
 const release=second.acquire('alice','chat');assert.throws(release,/disk unavailable/);assert.equal(second.busy,false);assert.equal(second.snapshot().available,false);assert.throws(()=>second.acquire('bob','chat'),e=>e.status===503);
});
