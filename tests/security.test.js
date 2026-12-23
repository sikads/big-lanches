const {test}=require('node:test'),assert=require('node:assert/strict');
const auth=require('../lib/auth'),{createMock}=require('./mock-db');
test('Hash salted, senha incorreta, sessão assinada, HTTPS e rotas administrativas',async()=>{
 const password='uma-senha-de-teste-segura';
 const first=await auth.hashPassword(password),second=await auth.hashPassword(password);
 assert.notEqual(first,second);assert.ok(!first.includes(password));
 process.env.ADMIN_PASSWORD_HASH=first;process.env.SESSION_SECRET='mock-session-secret-abcdefghijklmnopqrstuvwxyz';
 process.env.SUPABASE_SERVICE_ROLE_KEY='sb_secret_mock_testing_only';process.env.SUPABASE_URL='https://test.supabase.co';
 process.env.NODE_ENV='production';
 const original=global.fetch;global.fetch=createMock().fetchMock;
 try{
  const {handle}=await import('../api/orders.mjs');
  const req=(op,body,headers={},protocol='https')=>handle(new Request(protocol+'://test.example/api/orders?op='+op,{method:body===undefined?'GET':'POST',headers:body===undefined?headers:{'Content-Type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body)}));
  assert.equal(await auth.passwordOk(password),true);assert.equal(await auth.passwordOk('wrong'),false);
  for(const op of ['list','session'])assert.equal((await req(op)).status,401);
  for(const op of ['status','confirm-pix','print-state','logout','claim-print','ack-print'])assert.equal((await req(op,{})).status,401);
  assert.equal((await req('login',{password},{origin:'https://evil.example'})).status,403);
  assert.equal((await req('login',{password},{},'http')).status,403);
  assert.equal((await req('login',{password},{'sec-fetch-site':'cross-site'})).status,403);
  let r=await req('login',{password});assert.equal(r.status,200);
  const cookie=r.headers.get('Set-Cookie');for(const part of ['Secure','HttpOnly','SameSite=Strict'])assert.ok(cookie.includes(part));
  const signed=cookie.split(';')[0];
  assert.equal((await req('session',undefined,{cookie:signed})).status,200);
  assert.equal((await req('session',undefined,{cookie:signed+'a'})).status,401);
  process.env.ADMIN_PASSWORD_HASH=second;assert.equal((await req('session',undefined,{cookie:signed})).status,401);
  for(let n=0;n<4;n++)assert.equal((await req('login',{password:'wrong'})).status,401);
  r=await req('login',{password});assert.equal(r.status,429);assert.ok(r.headers.has('Retry-After'));
  assert.equal((await req('submit',{name:'x'.repeat(66000)})).status,413);
 }finally{global.fetch=original;delete process.env.NODE_ENV;}
});
