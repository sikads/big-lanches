import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {db,DBError}=require('../lib/db.js');
const {validate,UUID,STAGES,NEXT,InputError}=require('../lib/validate.js');
const auth=require('../lib/auth.js');

const TABLE='big_lanches_orders';
const PUBLIC_FIELDS='id,number,status,subtotal,delivery_fee,total,created_at';
const PANEL_FIELDS='id,number,customer_name,phone,mode,address,payment,notes,items,subtotal,delivery_fee,total,status,print_state,print_updated_at,created_at,updated_at';
const PRINT_FIELDS='id,number,customer_name,phone,mode,address,payment,notes,items,subtotal,delivery_fee,total,created_at,print_token';
const json=(body,status=200,extra={})=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra}});
const fail=(message,status)=>json({error:message},status);
function idOrThrow(id){if(typeof id!=='string'||!UUID.test(id))throw new InputError('Identificador inválido.');return id;}
async function parse(req){
  if(!req.headers.get('content-type')?.toLowerCase().includes('application/json'))throw new InputError('Formato de pedido inválido.',415);
  if(Number(req.headers.get('content-length')||0)>65536)throw new InputError('Pedido muito grande.',413);
  const raw=await req.text();
  if(raw.length>65536)throw new InputError('Pedido muito grande.',413);
  try{const body=JSON.parse(raw);if(!body||typeof body!=='object'||Array.isArray(body))throw Error();return body;}catch{throw new InputError('Dados inválidos.');}
}
async function limit(req,action,n,seconds){
  const ok=await db('rpc/big_lanches_rate_limit',{method:'POST',body:{p_bucket:auth.ipBucket(req,action),p_limit:n,p_seconds:seconds}});
  if(ok!==true)throw new InputError('Muitas tentativas. Aguarde alguns minutos e tente novamente.',429);
}
async function existingOrder(requestId){
  const rows=await db(TABLE+'?request_id=eq.'+requestId+'&select='+PUBLIC_FIELDS+',request_hash&limit=1');
  return rows?.[0];
}
function publicOrder(o){return {id:o.id,number:o.number,status:o.status,subtotal:o.subtotal,delivery_fee:o.delivery_fee,total:o.total,created_at:o.created_at};}
function safePrint(o){return Object.fromEntries(PRINT_FIELDS.split(',').map(key=>[key,o[key]]));}
async function changedOrder(id,expected,patch){
  const rows=await db(TABLE+'?id=eq.'+id+expected+'&select='+PANEL_FIELDS,{method:'PATCH',body:patch,prefer:'return=representation'});
  if(!rows?.length)throw new InputError('Este pedido mudou em outro dispositivo. Atualize o painel.',409);
  return rows[0];
}
async function handle(req){
 const url=new URL(req.url),op=url.searchParams.get('op');
 if(req.method!=='GET'&&req.method!=='POST')return fail('Método não permitido.',405);
 // Rejeita alterações originadas de outras páginas. Agentes locais não usam cookies.
 if(req.method==='POST'&&req.headers.get('origin')&&req.headers.get('origin')!==url.origin)return fail('Origem não autorizada.',403);
 try{
  if(op==='submit'&&req.method==='POST'){
   const order=validate(await parse(req));
   const old=await existingOrder(order.request_id);
   if(old){
    if(old.request_hash!==order.request_hash)return fail('O pedido já foi registrado com outros dados. Confira a confirmação.',409);
    return json({order:publicOrder(old)});
   }
   await limit(req,'order',6,300);
   try {
    const rows=await db(TABLE+'?select='+PUBLIC_FIELDS,{method:'POST',body:order,prefer:'return=representation'});
    if(!rows?.length)throw Error('Pedido sem retorno');
    return json({order:publicOrder(rows[0])},201);
   }catch(e){
    if(e instanceof DBError&&e.dbCode==='23505'){
      const previous=await existingOrder(order.request_id);
      if(previous?.request_hash===order.request_hash)return json({order:publicOrder(previous)});
      return fail('O identificador do pedido já foi usado.',409);
    }
    throw e;
   }
  }
  if(op==='track'&&req.method==='POST'){
   const id=idOrThrow((await parse(req)).id);
   await limit(req,'track',120,300);
   const rows=await db(TABLE+'?id=eq.'+id+'&select='+PUBLIC_FIELDS+'&limit=1');
   return rows?.length?json({order:publicOrder(rows[0])}):fail('Pedido não encontrado.',404);
  }
  if(op==='login'&&req.method==='POST'){
   const {password}=await parse(req);
   await limit(req,'login',8,900);
   if(!auth.passwordOk(password))return fail('Senha incorreta.',401);
   return json({ok:true},200,{'Set-Cookie':auth.cookie(auth.session(),req)});
  }
  if(op==='logout'&&req.method==='POST')return json({ok:true},200,{'Set-Cookie':auth.cookie('',req,true)});
  if(op==='claim-print'&&req.method==='POST'){
   if(!auth.agentOk(req))return fail('Agente de impressão não autorizado.',401);
   const rows=await db('rpc/big_lanches_claim_print',{method:'POST',body:{}});
   return json({job:rows?.length?safePrint(rows[0]):null});
  }
  if(op==='ack-print'&&req.method==='POST'){
   if(!auth.agentOk(req))return fail('Agente de impressão não autorizado.',401);
   const body=await parse(req),id=idOrThrow(body.id),token=idOrThrow(body.token);
   if(!['printed','error'].includes(body.result))return fail('Resultado inválido.',400);
   const rows=await db(TABLE+'?id=eq.'+id+'&print_token=eq.'+token+'&print_state=eq.printing&select=id',{method:'PATCH',body:{print_state:body.result,print_updated_at:new Date().toISOString()},prefer:'return=representation'});
   if(rows?.length)return json({ok:true});
   const after=await db(TABLE+'?id=eq.'+id+'&print_token=eq.'+token+'&select=print_state');
   if(after?.[0]?.print_state===body.result)return json({ok:true});
   return fail('Comanda não está mais reservada por este agente.',409);
  }
  if(!auth.authorized(req))return fail('Entre no painel para continuar.',401);
  if(op==='session'&&req.method==='GET')return json({ok:true});
  if(op==='list'&&req.method==='GET'){
   // Pedidos ativos nunca são escondidos pelo filtro de data. Histórico limitado aos últimos 7 dias.
   const cutoff=new Date(Date.now()-7*86400000).toISOString();
   const [active,history]=await Promise.all([
    db(TABLE+'?select='+PANEL_FIELDS+'&status=in.(novo,confirmado,preparando,pronto)&order=created_at.asc&limit=1000'),
    db(TABLE+'?select='+PANEL_FIELDS+'&status=in.(finalizado,cancelado)&created_at=gte.'+encodeURIComponent(cutoff)+'&order=created_at.desc&limit=250')
   ]);
   return json({orders:[...(active||[]),...(history||[])]});
  }
  if(op==='status'&&req.method==='POST'){
   const {id,from,to}=await parse(req);idOrThrow(id);
   if(!STAGES.includes(from)||!NEXT[from].includes(to))return fail('Mudança de status inválida.',400);
   const order=await changedOrder(id,'&status=eq.'+from,{status:to,updated_at:new Date().toISOString()});
   return json({order});
  }
  if(op==='print-state'&&req.method==='POST'){
   const {id,from,to}=await parse(req);idOrThrow(id);
   if(!['pending','printing','printed','error'].includes(from)||!['pending','printed','printing'].includes(to)||(to==='printing'&&!['pending','error'].includes(from)))return fail('Estado de impressão inválido.',400);
   const order=await changedOrder(id,'&print_state=eq.'+from,{print_state:to,print_token:null,print_updated_at:new Date().toISOString()});
   return json({order});
  }
  return fail('Rota não encontrada.',404);
 }catch(e){
  if(e instanceof InputError)return fail(e.message,e.status);
  // Não registra dados de clientes nem credenciais.
  console.error('Big Lanches API:',e?.name||'Error',e?.dbStatus||'',e?.dbCode||'');
  return fail('Sistema de pedidos temporariamente indisponível. Tente novamente.',503);
 }
}
export default {fetch:handle};
export {handle};
