'use strict';
const crypto=require('node:crypto');
const {promisify}=require('node:util');
const scrypt=promisify(crypto.scrypt);
const COOKIE='big_lanches_session';
const LIFE=8*60*60;
const PARAMS={N:32768,r:8,p:3,maxmem:64*1024*1024};
function equals(a,b){
 return crypto.timingSafeEqual(crypto.createHash('sha256').update(String(a)).digest(),crypto.createHash('sha256').update(String(b)).digest());
}
function secret(){const s=process.env.SESSION_SECRET||'';if(s.length<32)throw Error('Configuração de sessão ausente.');return s;}
function storedHash(){
 const h=process.env.ADMIN_PASSWORD_HASH||'';
 if(!/^scrypt-v1:[0-9a-f]{32}:[0-9a-f]{64}$/.test(h))throw Error('Hash do painel não configurado.');
 return h;
}
async function hashPassword(value){
 if(typeof value!=='string'||value.length<12||Buffer.byteLength(value)>256)throw Error('Use uma senha exclusiva de 12 a 256 bytes.');
 const salt=crypto.randomBytes(16);
 return 'scrypt-v1:'+salt.toString('hex')+':'+(await scrypt(value,salt,32,PARAMS)).toString('hex');
}
async function passwordOk(value){
 const [,salt,hash]=storedHash().split(':');
 if(typeof value!=='string'||Buffer.byteLength(value)>256)return false;
 const derived=await scrypt(value,Buffer.from(salt,'hex'),32,PARAMS);
 return crypto.timingSafeEqual(derived,Buffer.from(hash,'hex'));
}
function sign(payload){return crypto.createHmac('sha256',secret()).update('panel-v2:'+storedHash()+':'+payload).digest('base64url');}
function session(){const body=Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+LIFE,nonce:crypto.randomBytes(16).toString('hex')})).toString('base64url');return body+'.'+sign(body);}
function tokenFrom(req){
 const val=(req.headers.get('cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='));
 if(!val)return '';
 const token=val.slice(COOKIE.length+1);return token.length<=1024?token:'';
}
function tokenHash(token){return crypto.createHash('sha256').update(token).digest('hex');}
function authorized(req){
 const token=tokenFrom(req);if(!token)return false;
 const [body,sig,...rest]=token.split('.');
 if(!body||!sig||rest.length)return false;
 try{if(!equals(sign(body),sig))return false;const p=JSON.parse(Buffer.from(body,'base64url').toString());return Number.isInteger(p.exp)&&p.exp>Math.floor(Date.now()/1000)&&p.exp<=Math.floor(Date.now()/1000)+LIFE;}catch{return false;}
}
function isProduction(){return !!process.env.VERCEL||process.env.NODE_ENV==='production';}
function cookie(token,req,clear=false){
 const secure=new URL(req.url).protocol==='https:'||isProduction();
 return COOKIE+'='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(clear?0:LIFE)+(secure?'; Secure':'');
}
function agentOk(req){
 const s=process.env.PRINT_AGENT_KEY||'';
 return s.length>=32&&equals(req.headers.get('authorization')||'','Bearer '+s);
}
function ipBucket(req,action){
 // Vercel sobrescreve esses cabeçalhos; no dev local não confiamos em headers do visitante.
 const ip=process.env.VERCEL?(req.headers.get('x-vercel-forwarded-for')||req.headers.get('x-forwarded-for')||'unknown').split(',')[0].trim():'local';
 return action+':'+crypto.createHmac('sha256',secret()).update(ip).digest('hex');
}
module.exports={tokenFrom,tokenHash,LIFE,hashPassword,passwordOk,session,authorized,cookie,agentOk,ipBucket,isProduction};
