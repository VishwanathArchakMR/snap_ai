export class RequestError extends Error {constructor(status,message){super(message);this.status=status;}}
export async function readJson(req,limit){
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw new RequestError(415,'JSON required.');
  if(Number(req.headers['content-length'])>limit){req.resume();throw new RequestError(413,'Request too large.');}
  const chunks=[];let length=0;
  for await(const chunk of req){length+=chunk.length;if(length>limit)throw new RequestError(413,'Request too large.');chunks.push(chunk);}
  let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new RequestError(400,'Invalid JSON.');}
  if(!body||typeof body!=='object'||Array.isArray(body))throw new RequestError(400,'Invalid request.');
  return body;
}
// Revalidate the originally authenticated session after any asynchronous body read.
// Never allow a revoked session to mutate state or start an external request.
export function authenticatedBody(req,session,access,read=readJson,ready=()=>true){
 return async limit=>{
  const body=await read(req,limit);
  const current=access.validate?await access.validate(req.headers.cookie):access.session(req.headers.cookie);
  if(!current||current.id!==session.id)throw new RequestError(401,'Session expired.');
  if(!ready())throw new RequestError(503,'Account storage unavailable. Contact the operator.');
  return body;
 };
}
// Reserve the route's maximum body size before reading. This bounds simultaneous
// input-buffer reservations, not total process heap (parsed objects cost extra).
export function createBodyBudget({capacity=16*1024*1024,read=readJson}={}){
 let reserved=0,rejected=0;
 return {
  async read(req,limit){
   if(!Number.isSafeInteger(limit)||limit<1)throw Error('Invalid route body limit.');
   if(limit>capacity-reserved){rejected++;throw new RequestError(429,'Request capacity reached. Try again.');}
   reserved+=limit;
   try{return await read(req,limit);}finally{reserved-=limit;}
  },
  snapshot(){return {capacityBytes:capacity,reservedBytes:reserved,rejected};}
 };
}
