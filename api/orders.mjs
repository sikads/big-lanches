import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {db,DBError}=require('../lib/db.js');
const {validate,UUID,STAGES,NEXT,InputError}=require('../lib/validate.js');
const auth=require('../lib/auth.js');
const {orderPix,publicPix}=require('../lib/pix.js');

const TABLE='big_lanches_orders';
const SESSIONS='big_lanches_admin_sessions';
const SUMMARY_FIELDS='id,number,status,subtotal,delivery_fee,total,created_at,payment,mode,items,pix_paid_at,pix_expired_at,pix_expires_at';
const PUBLIC_FIELDS=SUMMARY_FIELDS+',pix_payload,pix_txid';
const PANEL_FIELDS='id,number,customer_name,phone,mode,address,payment,notes,items,subtotal,delivery_fee,total,status,print_state,print_updated_at,created_at,updated_at,pix_txid,pix_paid_at,cash_given,finalized_at,pix_expired_at,pix_expires_at';
const PRINT_FIELDS='id,number,customer_name,phone,mode,address,payment,notes,items,subtotal,delivery_fee,total,created_at,print_token,cash_given,pix_paid_at';
const json=(body,status=200,extra={})=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra}});
const fail=(message,status)=>json({error:message},status);
const expire=ids=>db('rpc/big_lanches_expire_pix',{method:'POST',body:{p_ids:ids??null}});
function idOrThrow(id){if(typeof id!=='string'||!UUID.test(id))throw new InputError('Identificador inválido.');return id;}
async function parse(req){
  if(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')throw new InputError('Formato de pedido inválido.',415);
  if(Number(req.headers.get('content-length')||0)>65536)throw new InputError('Pedido muito grande.',413);
  const reader=req.body?.getReader();
  if(!reader)throw new InputError('Dados inválidos.');
  const chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536){await reader.cancel();throw new InputError('Pedido muito grande.',413);}chunks.push(Buffer.from(value));}}finally{reader.releaseLock();}
  const raw=Buffer.concat(chunks).toString('utf8');
  try{const body=JSON.parse(raw);if(!body||typeof body!=='object'||Array.isArray(body))throw Error();return body;}catch{throw new InputError('Dados inválidos.');}
}
async function limit(req,action,n,seconds){
  const ok=await db('rpc/big_lanches_rate_limit',{method:'POST',body:{p_bucket:auth.ipBucket(req,action),p_limit:n,p_seconds:seconds}});
  if(ok!==true){const error=new InputError('Muitas tentativas. Aguarde alguns minutos e tente novamente.',429);error.retryAfter=seconds;throw error;}
}
async function existingOrder(requestId){
  const rows=await db(TABLE+'?request_id=eq.'+requestId+'&select='+PUBLIC_FIELDS+',request_hash&limit=1');
  return rows?.[0];
}
// O UUID aleatório funciona como identificador privado de acompanhamento.
 // Não devolve nome, telefone, endereço, observações ou credenciais da cozinha.
function orderSummary(o){
 return {id:o.id,number:o.number,status:o.status,subtotal:o.subtotal,delivery_fee:o.delivery_fee,total:o.total,created_at:o.created_at,payment:o.payment,mode:o.mode,pix_confirmed:Boolean(o.pix_paid_at),pix_expired:Boolean(o.pix_expired_at),items:(Array.isArray(o.items)?o.items:[]).map(i=>({name:i.name,quantity:i.quantity}))};
}
async function publicOrder(o){return {...orderSummary(o),pix:await publicPix(o)};}
function safePrint(o){return Object.fromEntries(PRINT_FIELDS.split(',').map(key=>[key,o[key]]));}
async function changedOrder(id,expected,patch){
  const rows=await db(TABLE+'?id=eq.'+id+expected+'&select='+PANEL_FIELDS,{method:'PATCH',body:patch,prefer:'return=representation'});
  if(!rows?.length)throw new InputError('Este pedido mudou em outro dispositivo. Atualize o painel.',409);
  return rows[0];
}
async function handle(req){
 const url=new URL(req.url),op=url.searchParams.get('op');
 if(auth.isProduction()&&(url.protocol!=='https:'||(req.headers.get('x-forwarded-proto')&&req.headers.get('x-forwarded-proto')!=='https')))return fail('Use uma conexão HTTPS.',403);
 if(req.method!=='GET'&&req.method!=='POST')return json({error:'Método não permitido.'},405,{'Allow':'GET, POST'});
 if(req.method==='POST'&&req.headers.get('sec-fetch-site')==='cross-site')return fail('Origem não autorizada.',403);
 // Rejeita alterações originadas de outras páginas. Agentes locais não usam cookies.
 if(req.method==='POST'&&req.headers.get('origin')&&req.headers.get('origin')!==url.origin)return fail('Origem não autorizada.',403);
 try{
  if(op==='submit'&&req.method==='POST'){
   await limit(req,'order',30,300);
   const order=validate(await parse(req));
   const old=await existingOrder(order.request_id);
   if(old){
    if(old.request_hash!==order.request_hash)return fail('O pedido já foi registrado com outros dados. Confira a confirmação.',409);
    await expire([old.id]);return json({order:await publicOrder(await existingOrder(order.request_id))});
   }
   try {
    const rows=await db(TABLE+'?select='+PUBLIC_FIELDS,{method:'POST',body:{...order,...orderPix(order)},prefer:'return=representation'});
    if(!rows?.length)throw Error('Pedido sem retorno');
    return json({order:await publicOrder(rows[0])},201);
   }catch(e){
    if(e instanceof DBError&&e.dbCode==='23505'){
      const previous=await existingOrder(order.request_id);
      if(previous?.request_hash===order.request_hash)return json({order:await publicOrder(previous)});
      return fail('O identificador do pedido já foi usado.',409);
    }
    throw e;
   }
  }
  if(op==='track'&&req.method==='POST'){
   await limit(req,'track',180,300);
   const id=idOrThrow((await parse(req)).id);
   await expire([id]);
   const rows=await db(TABLE+'?id=eq.'+id+'&select='+PUBLIC_FIELDS+'&limit=1');
   return rows?.length?json({order:await publicOrder(rows[0])}):fail('Pedido não encontrado.',404);
  }
  if(op==='history'&&req.method==='POST'){
   await limit(req,'history',180,300);
   const {ids}=await parse(req);
   if(!Array.isArray(ids)||ids.length<1||ids.length>50)throw new InputError('Lista de pedidos inválida.');
   const unique=[...new Set(ids.map(idOrThrow))];
   await expire(unique);
   const rows=await db(TABLE+'?id=in.('+unique.join(',')+')&select='+SUMMARY_FIELDS+'&limit=50');
   return json({orders:(rows||[]).map(orderSummary)});
  }
  if(op==='login'&&req.method==='POST'){
   await limit(req,'login',5,900);
   const {password}=await parse(req);
   if(!await auth.passwordOk(password))return fail('Senha incorreta.',401);
   const token=auth.session(),expires_at=new Date(Date.now()+auth.LIFE*1000).toISOString();
   await db(SESSIONS+'?expires_at=lte.'+encodeURIComponent(new Date().toISOString()),{method:'DELETE'});
   await db(SESSIONS,{method:'POST',body:{token_hash:auth.tokenHash(token),expires_at},prefer:'return=minimal'});
   return json({ok:true},200,{'Set-Cookie':auth.cookie(token,req)});
  }
  
  if(op==='claim-print'&&req.method==='POST'){
   await limit(req,'print',180,300);
   if(!auth.agentOk(req))return fail('Agente de impressão não autorizado.',401);
   await expire();
   const rows=await db('rpc/big_lanches_claim_print',{method:'POST',body:{}});
   return json({job:rows?.length?safePrint(rows[0]):null});
  }
  if(op==='ack-print'&&req.method==='POST'){
   await limit(req,'print',180,300);
   if(!auth.agentOk(req))return fail('Agente de impressão não autorizado.',401);
   const body=await parse(req),id=idOrThrow(body.id),token=idOrThrow(body.token);
   if(!['printed','error'].includes(body.result))return fail('Resultado inválido.',400);
   const rows=await db(TABLE+'?id=eq.'+id+'&print_token=eq.'+token+'&print_state=eq.printing&select=id',{method:'PATCH',body:{print_state:body.result,print_updated_at:new Date().toISOString()},prefer:'return=representation'});
   if(rows?.length)return json({ok:true});
   const after=await db(TABLE+'?id=eq.'+id+'&print_token=eq.'+token+'&select=print_state');
   if(after?.[0]?.print_state===body.result)return json({ok:true});
   return fail('Comanda não está mais reservada por este agente.',409);
  }
  await limit(req,'admin',300,300);
  if(!auth.authorized(req))return fail('Entre no painel para continuar.',401);
  const sessionHash=auth.tokenHash(auth.tokenFrom(req));
  const live=await db(SESSIONS+'?token_hash=eq.'+sessionHash+'&expires_at=gt.'+encodeURIComponent(new Date().toISOString())+'&select=token_hash&limit=1');
  if(!live?.length)return fail('Entre no painel para continuar.',401);
  if(op==='logout'&&req.method==='POST'){
   await db(SESSIONS+'?token_hash=eq.'+sessionHash,{method:'DELETE'});
   return json({ok:true},200,{'Set-Cookie':auth.cookie('',req,true)});
  }
  if(op==='session'&&req.method==='GET')return json({ok:true});
  if(op==='list'&&req.method==='GET'){
   await expire();
   // Pedidos ativos nunca são escondidos pelo filtro de data. Histórico limitado aos últimos 7 dias.
   const cutoff=new Date(Date.now()-7*86400000).toISOString();
   const [active,history,sales]=await Promise.all([
    db(TABLE+'?select='+PANEL_FIELDS+'&status=in.(novo,confirmado,preparando,pronto,em_entrega)&order=created_at.asc&limit=1000'),
    db(TABLE+'?select='+PANEL_FIELDS+'&status=in.(finalizado,cancelado)&updated_at=gte.'+encodeURIComponent(cutoff)+'&order=updated_at.desc&limit=250'),
    db('rpc/big_lanches_sales_summary',{method:'POST',body:{}})
   ]);
   return json({orders:[...(active||[]),...(history||[])],sales:sales?.[0]||{today_count:0,today_total:0,week_count:0,week_total:0}});
  }
  if(op==='confirm-pix'&&req.method==='POST'){
   const {id}=await parse(req);idOrThrow(id);
   await expire([id]);
   const order=await changedOrder(id,'&payment=eq.Pix&pix_paid_at=is.null&status=neq.cancelado',{pix_paid_at:new Date().toISOString(),updated_at:new Date().toISOString()});
   return json({order});
  }
  if(op==='status'&&req.method==='POST'){
   const {id,from,to}=await parse(req);idOrThrow(id);
   if(!STAGES.includes(from)||!NEXT[from].includes(to))return fail('Mudança de status inválida.',400);
   await expire([id]);
   const now=new Date().toISOString();
   // O fluxo de entrega exige despacho antes de finalizar; retirada não pode ser despachada.
   let modeFilter='';
   if(to!=='cancelado'){
    const rows=await db(TABLE+'?id=eq.'+id+'&select=mode,payment,pix_paid_at,status&limit=1');
    const current=rows?.[0];
    if(!current||current.status!==from)return fail('Este pedido mudou em outro dispositivo. Atualize o painel.',409);
    if(to==='em_entrega'&&current.mode!=='Entrega')return fail('Somente pedidos de entrega podem sair para entrega.',409);
    if(to==='finalizado'&&current.mode==='Entrega'&&from!=='em_entrega')return fail('Marque o pedido como saiu para entrega antes de finalizar.',409);
    if(current.payment==='Pix'&&!current.pix_paid_at)return fail('Confirme o recebimento do Pix no banco antes de avançar o pedido.',409);
    modeFilter='&mode=eq.'+current.mode;
   }
   const order=await changedOrder(id,'&status=eq.'+from+modeFilter,{status:to,updated_at:now,...(to==='finalizado'?{finalized_at:now}:{})});
   return json({order});
  }
  if(op==='print-state'&&req.method==='POST'){
   const {id,from,to}=await parse(req);idOrThrow(id);
   await expire([id]);
   if(!['pending','printing','printed','error'].includes(from)||!['pending','printed','printing'].includes(to)||(to==='printing'&&!['pending','error'].includes(from)))return fail('Estado de impressão inválido.',400);
   const order=await changedOrder(id,'&status=neq.cancelado&print_state=eq.'+from,{print_state:to,print_token:null,print_updated_at:new Date().toISOString()});
   return json({order});
  }
  return fail('Rota não encontrada.',404);
 }catch(e){
  if(e instanceof DBError&&e.dbCode==='P0001')return fail('Pedido Pix expirado. Confira o histórico.',409);
  if(e instanceof InputError)return e.status===429?json({error:e.message},429,{'Retry-After':String(e.retryAfter||300)}):fail(e.message,e.status);
  // Não registra dados de clientes nem credenciais.
  if(!auth.isProduction())console.error('Big Lanches API:',e?.name||'Error',e?.dbStatus||'',e?.dbCode||'');
  return fail('Sistema de pedidos temporariamente indisponível. Tente novamente.',503);
 }
}
export default {fetch:handle};
export {handle};
