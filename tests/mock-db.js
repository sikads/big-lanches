// Banco em memória usado SOMENTE nos testes. Nunca é incluído no build público.
const {randomUUID}=require('node:crypto');
function createMock(){
 let orders=[], seq=0;
 const fetchMock=async(url,options={})=>{
  const u=new URL(url);const path=u.pathname.split('/rest/v1/')[1];
  const method=options.method||'GET';const body=options.body?JSON.parse(options.body):null;
  const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
  if(path==='rpc/big_lanches_rate_limit')return reply(true);
  if(path==='rpc/big_lanches_sales_summary'){
    const sold=orders.filter(o=>o.status==='finalizado');
    return reply([{today_count:sold.length,today_total:sold.reduce((sum,o)=>sum+o.total,0),week_count:sold.length,week_total:sold.reduce((sum,o)=>sum+o.total,0)}]);
  }
  if(path==='rpc/big_lanches_claim_print'){
   const o=orders.find(o=>o.print_state==='pending'&&['confirmado','preparando','pronto','em_entrega'].includes(o.status));
   if(!o)return reply([]);
   Object.assign(o,{print_state:'printing',print_token:randomUUID(),print_updated_at:new Date().toISOString()});return reply([o]);
  }
  if(path!=='big_lanches_orders')return reply({code:'404'},404);
  let matches=orders.filter(o=>[...u.searchParams.entries()].every(([key,value])=>{
   if(value==='is.null')return o[key]==null;
   if(value.startsWith('neq.'))return String(o[key])!==value.slice(4);
   if(value.startsWith('eq.'))return String(o[key])===value.slice(3);
   if(value.startsWith('in.('))return value.slice(4,-1).split(',').includes(o[key]);
   if(value.startsWith('gte.'))return String(o[key])>=value.slice(4);
   return true;
  }));
  if(method==='POST'){
   if(orders.some(o=>o.request_id===body.request_id))return reply({code:'23505'},409);
   const o={...body,id:randomUUID(),number:++seq,status:'novo',delivery_fee:body.mode==='Entrega'?100:0,total:body.subtotal+(body.mode==='Entrega'?100:0),print_state:'pending',created_at:new Date().toISOString(),updated_at:new Date().toISOString()};orders.push(o);matches=[o];
  }
  if(method==='PATCH')matches.forEach(o=>Object.assign(o,body));
  const selected=u.searchParams.get('select');
  if(selected)matches=matches.map(o=>Object.fromEntries(selected.split(',').map(k=>[k,o[k]])));
  return reply(matches);
 };
 return {fetchMock};
}
module.exports={createMock};
