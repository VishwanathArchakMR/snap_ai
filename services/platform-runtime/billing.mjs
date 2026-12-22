import {createHmac,timingSafeEqual} from 'node:crypto';
import {transaction} from './db.mjs';
import {uuid} from './jobs.mjs';
export function billingConfig(env){
 const key=env.STRIPE_TEST_SECRET_KEY,price=env.STRIPE_TEST_PRICE_ID,secret=env.STRIPE_TEST_WEBHOOK_SECRET,origin=env.SNAP_BILLING_RETURN_ORIGIN;
 if(!key&&!price&&!secret&&!origin)return null;
 if(!/^sk_test_[A-Za-z0-9]+$/.test(key||'')||!/^price_[A-Za-z0-9]+$/.test(price||'')||!/^whsec_[A-Za-z0-9]+$/.test(secret||''))throw Error('Only fully configured Stripe test credentials are permitted.');
 const u=new URL(origin);if(u.protocol!=='https:'||u.origin!==origin||u.username||u.password)throw Error('Exact HTTPS billing return origin required.');
 return {key,price,secret,origin};
}
export async function checkout(config,workspace,requestKey,fetchImpl=fetch){
 if(!config||!uuid(workspace)||typeof requestKey!=='string'||! /^[a-zA-Z0-9_-]{16,64}$/.test(requestKey))throw Error('Invalid test checkout request.');
 const body=new URLSearchParams({mode:'subscription','line_items[0][price]':config.price,'line_items[0][quantity]':'1','subscription_data[metadata][workspace_id]':workspace,client_reference_id:workspace,success_url:config.origin+'/billing?result=success',cancel_url:config.origin+'/billing?result=cancel'});
 const res=await fetchImpl('https://api.stripe.com/v1/checkout/sessions',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+config.key,'Content-Type':'application/x-www-form-urlencoded','Idempotency-Key':workspace+':'+requestKey},body});
 if(!res.ok)throw Error('Test checkout unavailable.');
 const data=await res.json(),url=new URL(data.url);
 if(data.livemode!==false||url.protocol!=='https:'||url.hostname!=='checkout.stripe.com'||url.username||url.password)throw Error('Invalid test checkout response.');
 return {url:url.href,testMode:true};
}
export function verifyEvent(raw,header,secret,now=Date.now()){
 if(typeof header!=='string'||header.length>4096||!Buffer.isBuffer(raw)||raw.length>256000)throw Error('Invalid webhook.');
 const fields=header.split(',').map(v=>v.split('='));
 const stamps=fields.filter(([k])=>k==='t');if(stamps.length!==1||!/^\d+$/.test(stamps[0][1]||''))throw Error('Invalid webhook timestamp.');
 const stamp=Number(stamps[0][1]);if(!Number.isSafeInteger(stamp)||Math.abs(Math.floor(now/1000)-stamp)>300)throw Error('Expired webhook.');
 const expected=createHmac('sha256',secret).update(String(stamp)+'.').update(raw).digest();
 if(!fields.some(([k,v])=>k==='v1'&&/^[a-f0-9]{64}$/.test(v||'')&&timingSafeEqual(expected,Buffer.from(v,'hex'))))throw Error('Invalid webhook signature.');
 const event=JSON.parse(raw.toString('utf8'));
 if(event.livemode!==false||!/^evt_[A-Za-z0-9]+$/.test(event.id||'')||!Number.isSafeInteger(event.created)||event.created<0)throw Error('Only test-mode events accepted.');
 return event;
}
export async function applyEvent(db,config,event){
 if(!['customer.subscription.created','customer.subscription.updated','customer.subscription.deleted'].includes(event.type))return {ignored:true};
 const obj=event.data?.object,workspace=obj?.metadata?.workspace_id;
 const price=obj?.items?.data?.[0]?.price?.id,status=event.type.endsWith('.deleted')?'canceled':obj?.status;
 if(!uuid(workspace)||!/^sub_[A-Za-z0-9]+$/.test(obj?.id||'')||obj?.items?.data?.length!==1||price!==config.price||!['incomplete','incomplete_expired','trialing','active','past_due','canceled','unpaid','paused'].includes(status))throw Error('Invalid subscription event.');
 return transaction(db,async c=>{
  const inserted=await c.query('INSERT INTO billing_events(event_id,workspace_id,event_type) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[event.id,workspace,event.type]);
  if(!inserted.rowCount)return {duplicate:true};
  // Reject stale events, including events for a different subscription once one is tracked.
  await c.query(\`INSERT INTO subscriptions(workspace_id,subscription_id,status,price_id,event_created) VALUES($1,$2,$3,$4,$5)
  ON CONFLICT(workspace_id) DO UPDATE SET status=excluded.status,event_created=excluded.event_created
  WHERE subscriptions.subscription_id=excluded.subscription_id AND subscriptions.event_created<excluded.event_created\`,[workspace,obj.id,status,price,event.created]);
  return {received:true};
 });
}
