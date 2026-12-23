const {test}=require('node:test'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const {createMock}=require('./mock-db');
test('API: pedido, idempotência, painel protegido, status e impressão',async()=>{
 process.env.SUPABASE_SERVICE_ROLE_KEY='sb_secret_mock_testing_only';
 process.env.SUPABASE_URL='https://test.supabase.co';
 const password='test-password-only-2026';
 process.env.ADMIN_PASSWORD_HASH=await require('../lib/auth').hashPassword(password);
 process.env.SESSION_SECRET='mock-session-secret-abcdefghijklmnopqrstuvwxyz';
 process.env.PRINT_AGENT_KEY='mock-print-agent-secret-abcdefghijklmnopqrstuvwxyz';
 const saved=global.fetch;const mock=createMock();global.fetch=mock.fetchMock;
 try{
 const {handle}=await import('../api/orders.mjs');
 const req=(op,body,headers={})=>handle(new Request('https://big-lanches.test/api/orders?op='+op,{method:body===undefined?'GET':'POST',headers:body===undefined?headers:{'Content-Type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body)}));
 const payload={request_id:randomUUID(),name:'Cliente teste',phone:'86999999999',mode:'Entrega',address:'Rua de teste, 10',payment:'Pix',items:[{productId:'big-0',quantity:2,price:10}]};
 let a=await req('submit',payload);assert.equal(a.status,201);const order=(await a.json()).order;
 assert.equal(order.subtotal,3000);assert.equal(order.delivery_fee,100);assert.equal(order.total,3100);assert.equal(order.number,1);assert.equal(order.status,'novo');assert.equal(order.pix.state,'pending');assert.match(order.pix.qr,/^data:image\/png;base64,/);assert.ok(order.pix.code.includes('540531.00'));assert.ok(Math.abs(new Date(order.pix.expires_at).getTime()-new Date(order.created_at).getTime()-300000)<1000);
 a=await req('submit',payload);assert.equal((await a.json()).order.id,order.id);
 a=await req('submit',{...payload,name:'Outro cliente'});assert.equal(a.status,409);
 a=await req('list');assert.equal(a.status,401);a=await req('confirm-pix',{id:order.id});assert.equal(a.status,401);
 a=await req('login',{password:'incorreta'});assert.equal(a.status,401);
 a=await req('login',{password:password});assert.equal(a.status,200);
 const cookie=a.headers.get('set-cookie').split(';')[0],admin={cookie};
 a=await req('list',undefined,admin);assert.equal((await a.json()).orders.length,1);
 a=await req('status',{id:order.id,from:'novo',to:'finalizado'},admin);assert.equal(a.status,400);
 a=await req('status',{id:order.id,from:'novo',to:'confirmado'},admin);assert.equal(a.status,409);
 a=await req('confirm-pix',{id:order.id},admin);assert.equal(a.status,200);assert.ok((await a.json()).order.pix_paid_at);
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
 a=await req('status',{id:order.id,from:'pronto',to:'finalizado'},admin);assert.equal(a.status,409);
 a=await req('status',{id:order.id,from:'pronto',to:'em_entrega'});assert.equal(a.status,401);
 a=await req('status',{id:order.id,from:'pronto',to:'em_entrega'},admin);assert.equal(a.status,200);assert.equal((await a.json()).order.status,'em_entrega');
 a=await req('track',{id:order.id});assert.equal((await a.json()).order.status,'em_entrega');
 a=await req('history',{ids:[order.id]});assert.equal((await a.json()).orders[0].status,'em_entrega');
 a=await req('list',undefined,admin);let deliveryList=await a.json();assert.equal(deliveryList.orders[0].status,'em_entrega');assert.equal(deliveryList.sales.today_count,0);
 a=await req('track',{id:order.id});const paid=(await a.json()).order;assert.equal(paid.pix.state,'confirmed');assert.equal(paid.pix.code,undefined);assert.equal(paid.pix.qr,undefined);assert.equal(paid.pix_confirmed,true);
 a=await req('status',{id:order.id,from:'em_entrega',to:'finalizado'},admin);assert.equal(a.status,200);
 const cashPayload={...payload,request_id:randomUUID(),payment:'Dinheiro',cash_given:5000};
 a=await req('submit',{...cashPayload,cash_given:100});assert.equal(a.status,400);
 a=await req('submit',cashPayload);assert.equal(a.status,201);const cashOrder=(await a.json()).order;assert.equal(cashOrder.pix,null);
 a=await req('list',undefined,admin);const data=await a.json();assert.equal(data.sales.today_count,1);assert.equal(data.sales.today_total,3100);
 assert.equal(data.orders.find(o=>o.id===cashOrder.id).cash_given,5000);
 a=await req('status',{id:cashOrder.id,from:'novo',to:'cancelado'},admin);assert.equal(a.status,200);
 a=await req('list',undefined,admin);assert.equal((await a.json()).sales.today_total,3100);
 // O histórico só retorna IDs solicitados e não inclui dados pessoais nem códigos de pagamento.
 a=await req('history',{ids:[order.id,order.id,randomUUID()]});assert.equal(a.status,200);
 const history=(await a.json()).orders;assert.equal(history.length,1);assert.equal(history[0].id,order.id);assert.equal(history[0].status,'finalizado');assert.equal(history[0].pix_confirmed,true);assert.equal(history[0].items[0].quantity,2);
 for(const privateField of ['customer_name','phone','address','notes','request_hash','pix_payload','pix','pix_txid','cash_given'])assert.equal(history[0][privateField],undefined);
 assert.deepEqual(Object.keys(history[0].items[0]).sort(),['name','quantity']);
 a=await req('history',{ids:[order.id,cashOrder.id]});assert.equal((await a.json()).orders.length,2);
 a=await req('history',{ids:[randomUUID()]});assert.deepEqual((await a.json()).orders,[]);
 for(const ids of [[],['1'],['x)&select=*'],Array(51).fill(order.id),order.id]){a=await req('history',{ids});assert.equal(a.status,400);}
 // A retirada não tem etapa de despacho e finaliza diretamente.
 a=await req('submit',{...payload,request_id:randomUUID(),mode:'Retirada',payment:'Dinheiro'});assert.equal(a.status,201);const pickup=(await a.json()).order;
 for(const [from,to] of [['novo','confirmado'],['confirmado','pronto']]){a=await req('status',{id:pickup.id,from,to},admin);assert.equal(a.status,200);}
 a=await req('status',{id:pickup.id,from:'pronto',to:'em_entrega'},admin);assert.equal(a.status,409);
 a=await req('status',{id:pickup.id,from:'pronto',to:'finalizado'},admin);assert.equal(a.status,200);
 // Expiração é aplicada no servidor e não depende do navegador.
 a=await req('submit',{...payload,request_id:randomUUID()});assert.equal(a.status,201);
 const expiredId=(await a.json()).order.id;mock.orders.find(o=>o.id===expiredId).pix_expires_at=new Date(Date.now()-1000).toISOString();
 a=await req('track',{id:expiredId});const expired=(await a.json()).order;assert.equal(expired.status,'cancelado');assert.equal(expired.pix_expired,true);assert.equal(expired.pix.state,'expired');assert.equal(expired.pix.code,undefined);
 a=await req('confirm-pix',{id:expiredId},admin);assert.equal(a.status,409);
 a=await req('history',{ids:[expiredId]});assert.equal((await a.json()).orders[0].pix_expired,true);
 a=await req('logout',{},admin);assert.match(a.headers.get('set-cookie'),/Max-Age=0/);
 a=await req('session',undefined,admin);assert.equal(a.status,401);
 }finally{global.fetch=saved;}
});
