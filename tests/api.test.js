const {test}=require('node:test'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const {createMock}=require('./mock-db');
test('API: pedido, idempotência, painel protegido, status e impressão',async()=>{
 process.env.SUPABASE_SERVICE_ROLE_KEY='sb_secret_mock_testing_only';
 process.env.SUPABASE_URL='https://test.supabase.co';
 process.env.ADMIN_PASSWORD='test-password-only-2026';
 process.env.SESSION_SECRET='mock-session-secret-abcdefghijklmnopqrstuvwxyz';
 process.env.PRINT_AGENT_KEY='mock-print-agent-secret-abcdefghijklmnopqrstuvwxyz';
 const saved=global.fetch;global.fetch=createMock().fetchMock;
 try{
 const {handle}=await import('../api/orders.mjs');
 const req=(op,body,headers={})=>handle(new Request('https://big-lanches.test/api/orders?op='+op,{method:body===undefined?'GET':'POST',headers:body===undefined?headers:{'Content-Type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body)}));
 const payload={request_id:randomUUID(),name:'Cliente teste',phone:'86999999999',mode:'Entrega',address:'Rua de teste, 10',payment:'Pix',items:[{productId:'big-0',quantity:2,price:10}]};
 let a=await req('submit',payload);assert.equal(a.status,201);const order=(await a.json()).order;
 assert.equal(order.subtotal,3000);assert.equal(order.delivery_fee,100);assert.equal(order.total,3100);assert.equal(order.number,1);assert.equal(order.status,'novo');
 a=await req('submit',payload);assert.equal((await a.json()).order.id,order.id);
 a=await req('submit',{...payload,name:'Outro cliente'});assert.equal(a.status,409);
 a=await req('list');assert.equal(a.status,401);
 a=await req('login',{password:'incorreta'});assert.equal(a.status,401);
 a=await req('login',{password:process.env.ADMIN_PASSWORD});assert.equal(a.status,200);
 const cookie=a.headers.get('set-cookie').split(';')[0],admin={cookie};
 a=await req('list',undefined,admin);assert.equal((await a.json()).orders.length,1);
 a=await req('status',{id:order.id,from:'novo',to:'finalizado'},admin);assert.equal(a.status,400);
 a=await req('status',{id:order.id,from:'novo',to:'confirmado'},admin);assert.equal(a.status,200);
 a=await req('status',{id:order.id,from:'novo',to:'confirmado'},admin);assert.equal(a.status,409);
 a=await req('track',{id:order.id});const tracked=(await a.json()).order;assert.equal(tracked.status,'confirmado');assert.equal(tracked.customer_name,undefined);
 a=await req('claim-print',{},{});assert.equal(a.status,401);
 const print={authorization:'Bearer '+process.env.PRINT_AGENT_KEY};
 a=await req('claim-print',{},print);const job=(await a.json()).job;assert.equal(job.id,order.id);
 a=await req('claim-print',{},print);assert.equal((await a.json()).job,null);
 a=await req('ack-print',{id:order.id,token:job.print_token,result:'printed'},print);assert.equal(a.status,200);
 a=await req('ack-print',{id:order.id,token:job.print_token,result:'printed'},print);assert.equal(a.status,200);
 a=await req('list',undefined,admin);assert.equal((await a.json()).orders[0].print_state,'printed');
 a=await req('status',{id:order.id,from:'confirmado',to:'preparando'},admin);assert.equal(a.status,200);
 a=await req('status',{id:order.id,from:'preparando',to:'pronto'},admin);assert.equal(a.status,200);
 a=await req('status',{id:order.id,from:'pronto',to:'finalizado'},admin);assert.equal(a.status,200);
 a=await req('logout',{},admin);assert.match(a.headers.get('set-cookie'),/Max-Age=0/);
 }finally{global.fetch=saved;}
});
