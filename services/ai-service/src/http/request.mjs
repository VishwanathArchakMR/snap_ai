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
export function authenticatedBody(req,session,access){
 return async limit=>{
  const body=await readJson(req,limit);
  const current=access.session(req.headers.cookie);
  if(!current||current.id!==session.id)throw new RequestError(401,'Session expired.');
  return body;
 };
}
