// Local closed-beta gate. This does not enable internet-facing networking.
export function launchSettings(env){
 const integer=(name,fallback,max)=>{
  const v=env[name];if(v===undefined||v==='')return fallback;
  if(typeof v!=='string'||!/^\d+$/.test(v)||Number(v)<1||Number(v)>max)throw Error(name+' must be a positive integer up to '+max+'.');
  return Number(v);
 };
 const hourlyLimit=integer('SNAP_HOURLY_LIMIT',30,1000);
 const accountHourlyLimit=integer('SNAP_ACCOUNT_HOURLY_LIMIT',hourlyLimit,1000);
 if(accountHourlyLimit>hourlyLimit)throw Error('Account analysis limit must not exceed the global limit.');
 const mode=env.SNAP_RELEASE_MODE||'pilot';
 if(!['pilot','closed-beta'].includes(mode))throw Error('Unsupported release mode. Public mode is not implemented.');
 if(mode==='closed-beta'){
  if(!['sqlite','sqlite-partitioned'].includes(env.SNAP_STORAGE)||!/^[a-f0-9]{64}$/i.test(env.SNAP_DATA_KEY||''))throw Error('Closed beta requires encrypted SQLite.');
  if(typeof env.SNAP_ACCESS_CODE!=='string'||env.SNAP_ACCESS_CODE.length<32)throw Error('Closed beta requires an explicit private access code of at least 32 characters.');
  if(env.SNAP_DISABLE_COMMUNITY!=='1'||env.SNAP_DISABLE_WELLNESS!=='1')throw Error('Initial closed beta requires community and wellness disabled pending safety review.');
 }
 return {mode,hourlyLimit,accountHourlyLimit};
}
