'use strict';
class DBError extends Error { constructor(status,code){super('Serviço de pedidos indisponível');this.dbStatus=status;this.dbCode=code;} }
function config(){
  const url=process.env.SUPABASE_URL||'https://wiojtpdsrxtjzspqyewg.supabase.co';
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!key||(!key.startsWith('sb_secret_')&&!key.startsWith('eyJ')))throw new Error('Configure SUPABASE_SERVICE_ROLE_KEY no servidor.');
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url))throw new Error('SUPABASE_URL inválida.');
  return {url:url.replace(/\/$/,''),key};
}
async function db(path,{method='GET',body,prefer}={}){
  const {url,key}=config();
  const headers={apikey:key,'Content-Type':'application/json',Accept:'application/json'};
  if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
  if(prefer)headers.Prefer=prefer;
  const response=await fetch(url+'/rest/v1/'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
  const data=await response.json().catch(()=>null);
  if(!response.ok)throw new DBError(response.status,data?.code);
  return data;
}
module.exports={db,DBError};
