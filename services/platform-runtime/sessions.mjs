import {createClient} from 'redis';
import {randomBytes,createHash} from 'node:crypto';
import {uuid} from './jobs.mjs';
const digest=value=>createHash('sha256').update(value).digest('hex');
const key=token=>'snap:session:'+digest(token);
const valid=token=>typeof token==='string'&&/^[a-f0-9]{64}$/.test(token);
export async function connectSessions(env=process.env){
 if(!env.REDIS_URL)throw Error('REDIS_URL required.');
 const client=createClient({url:env.REDIS_URL,socket:{connectTimeout:5000,reconnectStrategy:false}});client.on('error',()=>{});await client.connect();return client;
}
export function sessions(client){
 return {
 async issue(workspace){
  if(!uuid(workspace))throw Error('Invalid workspace.');
  const token=randomBytes(32).toString('hex');
  const generation=await client.get('snap:generation:'+workspace)??'0';
  await client.set(key(token),JSON.stringify({workspace,generation}),{EX:8*3600,NX:true});return token;
 },
 async read(token){
  if(!valid(token))return null;
  const value=await client.get(key(token));if(!value)return null;
  const session=JSON.parse(value),generation=await client.get('snap:generation:'+session.workspace)??'0';
  return generation===session.generation?{workspace:session.workspace}:null;
 },
 async revoke(token){if(valid(token))await client.del(key(token));},
 async revokeWorkspace(workspace){if(!uuid(workspace))throw Error('Invalid workspace.');await client.incr('snap:generation:'+workspace);}
 };
}
