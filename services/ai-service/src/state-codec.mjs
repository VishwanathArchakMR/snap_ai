import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
const prefix='snap-encrypted-v1:';
export function stateCodec(keyHex,context='SNAP.AI account store v1'){
 const aad=Buffer.from(context,'utf8');
 if(keyHex!==undefined&&keyHex!==''&&(typeof keyHex!=='string'||!/^[0-9a-f]{64}$/i.test(keyHex)))throw Error('SNAP_DATA_KEY must be a 32-byte hex key.');
 const key=keyHex?Buffer.from(keyHex,'hex'):null;
 return {encrypted:!!key,encode(state){
  const text=JSON.stringify(state);if(!key)return text;
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(aad);
  const body=Buffer.concat([cipher.update(text,'utf8'),cipher.final()]);
  return prefix+Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64');
 },decode(payload){
  if(!payload.startsWith(prefix)){if(key)throw Error('Plaintext store requires an offline migration into a new encrypted directory.');return JSON.parse(payload);}
  if(!key)throw Error('Encrypted store requires SNAP_DATA_KEY.');
  try{
   const bytes=Buffer.from(payload.slice(prefix.length),'base64');
   if(bytes.length<29)throw Error();
   const decipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));decipher.setAAD(aad);decipher.setAuthTag(bytes.subarray(12,28));
   return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString('utf8'));
  }catch{throw Error('Encrypted store authentication failed. Verify the key and backup integrity.');}
 }};
}
