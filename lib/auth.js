'use strict';
const crypto=require('node:crypto');
const COOKIE='big_lanches_session';
const LIFE=8*60*60;
function equals(a,b){
  return crypto.timingSafeEqual(crypto.createHash('sha256').update(String(a)).digest(),crypto.createHash('sha256').update(String(b)).digest());
}
function secret(){const s=process.env.SESSION_SECRET||'';if(s.length<32)throw Error('Configure SESSION_SECRET com pelo menos 32 caracteres.');return s;}
function passwordOk(value){const pw=process.env.ADMIN_PASSWORD||'';if(pw.length<12)throw Error('Configure ADMIN_PASSWORD com pelo menos 12 caracteres.');return typeof value==='string'&&value.length<=256&&equals(pw,value);}
function sign(payload){return crypto.createHmac('sha256',secret()).update(payload).digest('base64url');}
function session(){const body=Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+LIFE,nonce:crypto.randomBytes(16).toString('hex')})).toString('base64url');return body+'.'+sign(body);}
function authorized(req){
  const val=(req.headers.get('cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='));
  if(!val)return false;
  const token=val.slice(COOKIE.length+1);
  if(token.length>1024)return false;
  const [body,sig,...rest]=token.split('.');
  if(!body||!sig||rest.length||!equals(sign(body),sig))return false;
  try{const p=JSON.parse(Buffer.from(body,'base64url').toString());return Number.isInteger(p.exp)&&p.exp>=(Date.now()/1000);}catch{return false;}
}
function cookie(token,req,clear=false){
  const secure=new URL(req.url).protocol==='https:'||process.env.VERCEL;
  return COOKIE+'='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(clear?0:LIFE)+(secure?'; Secure':'');
}
function agentOk(req){
  const s=process.env.PRINT_AGENT_KEY||'';
  return s.length>=32&&equals(req.headers.get('authorization')||'','Bearer '+s);
}
function ipBucket(req,action){
  const ip=(req.headers.get('x-vercel-forwarded-for')||req.headers.get('x-forwarded-for')||'local').split(',')[0].trim();
  return action+':'+crypto.createHmac('sha256',secret()).update(ip).digest('hex');
}
module.exports={passwordOk,session,authorized,cookie,agentOk,ipBucket};
