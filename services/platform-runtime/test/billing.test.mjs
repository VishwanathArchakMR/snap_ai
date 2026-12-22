import test from 'node:test';import assert from 'node:assert/strict';import {createHmac,randomUUID} from 'node:crypto';
import {billingConfig,checkout,verifyEvent,applyEvent} from '../billing.mjs';
import {pool,migrate} from '../db.mjs';
const env={STRIPE_TEST_SECRET_KEY:'sk_test_synthetic',STRIPE_TEST_PRICE_ID:'price_test',STRIPE_TEST_WEBHOOK_SECRET:'whsec_synthetic',SNAP_BILLING_RETURN_ORIGIN:'https://beta.example.invalid'};
test('billing accepts test credentials only, fixed checkout and valid signed test events',async()=>{
 const config=billingConfig(env),workspace=randomUUID();
 assert.throws(()=>billingConfig({...env,STRIPE_TEST_SECRET_KEY:'sk_live_synthetic'}));
 const result=await checkout(config,workspace,'request-123456789012',async(url,opts)=>{assert.equal(url,'https://api.stripe.com/v1/checkout/sessions');assert.equal(opts.body.get('line_items[0][price]'),'price_test');assert.equal(opts.body.get('subscription_data[metadata][workspace_id]'),workspace);return {ok:true,json:async()=>({livemode:false,url:'https://checkout.stripe.com/c/test'})};});assert.equal(result.testMode,true);
 const raw=Buffer.from(JSON.stringify({id:'evt_test',livemode:false,created:123,type:'customer.subscription.updated'})),ts=Math.floor(Date.now()/1000);
 const sig=createHmac('sha256',config.secret).update(ts+'.').update(raw).digest('hex');
 assert.equal(verifyEvent(raw,'t='+ts+',v1='+sig,config.secret).id,'evt_test');
 assert.throws(()=>verifyEvent(raw,'t='+ts+',v1='+'0'.repeat(64),config.secret));
 assert.throws(()=>verifyEvent(raw,'t='+ts+',v1='+sig,config.secret,(ts+301)*1000));
});
test('signed event processing deduplicates and does not roll back subscription status with older events',async t=>{
 const db=pool();t.after(()=>db.end());await migrate(db);
 const workspace=randomUUID(),config=billingConfig(env),suffix=workspace.replaceAll('-','');
 await db.query('INSERT INTO workspaces(id) VALUES($1)',[workspace]);
 const event=(id,created,status)=>({id:'evt_'+suffix+id,created,type:'customer.subscription.updated',data:{object:{id:'sub_'+suffix,metadata:{workspace_id:workspace},status,items:{data:[{price:{id:'price_test'}}]}}}});
 const latest=event('1',200,'active');await applyEvent(db,config,latest);assert.deepEqual(await applyEvent(db,config,latest),{duplicate:true});await applyEvent(db,config,event('2',100,'past_due'));
 assert.equal((await db.query('SELECT status FROM subscriptions WHERE workspace_id=$1',[workspace])).rows[0].status,'active');
 await db.query('DELETE FROM workspaces WHERE id=$1',[workspace]);
});
