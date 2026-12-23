'use strict';
const {PRODUCTS,CATEGORIES,BUILDERS}=require('../public/menu.js');
const crypto=require('node:crypto');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STAGES=['novo','confirmado','preparando','pronto','em_entrega','finalizado','cancelado'];
const NEXT={novo:['confirmado','cancelado'],confirmado:['preparando','pronto','cancelado'],preparando:['pronto','cancelado'],pronto:['em_entrega','finalizado','cancelado'],em_entrega:['finalizado','cancelado'],finalizado:[],cancelado:[]};
class InputError extends Error { constructor(message,status=400){super(message);this.status=status;} }
function txt(v,max,label,required=false){
  if(v==null)v='';
  if(typeof v!=='string')throw new InputError(label+' inválido.');
  const s=v.trim();
  if(s.length>max||(required&&s.length<2)||/\x00/.test(s))throw new InputError(label+' inválido.');
  return s;
}
function validate(body){
  if(!body||typeof body!=='object'||typeof body.request_id!=='string'||!UUID.test(body.request_id))throw new InputError('Identificador do pedido inválido.');
  const customer_name=txt(body.name,100,'Nome',true);
  let phone=txt(body.phone,30,'Telefone',true).replace(/\D/g,'');
  if(phone.startsWith('55')&&phone.length>=12)phone=phone.slice(2);
  if(!/^\d{10,11}$/.test(phone))throw new InputError('Informe um telefone com DDD.');
  const mode=body.mode;
  if(!['Retirada','Entrega'].includes(mode))throw new InputError('Selecione retirada ou entrega.');
  const address=mode==='Entrega'?txt(body.address,300,'Endereço',true):'';
  if(!['Pix','Dinheiro','Cartão','Confirmar com a loja'].includes(body.payment))throw new InputError('Forma de pagamento inválida.');
  if(!Array.isArray(body.items)||body.items.length<1||body.items.length>50)throw new InputError('Carrinho inválido ou muito grande.');
  const items=body.items.map(item=>{
    if(!item||!Number.isInteger(item.quantity)||item.quantity<1||item.quantity>99)throw new InputError('Quantidade inválida.');
    const quantity=item.quantity;
    if(item.productId!==undefined&&item.productId!==null){
      if(typeof item.productId!=='string')throw new InputError('Produto inválido.');
      const p=PRODUCTS.find(p=>p.id===item.productId);
      if(!p)throw new InputError('Produto não encontrado. Atualize o cardápio.');
      return {productId:p.id,name:p.name,category:CATEGORIES.find(c=>c.id===p.category).name,quantity,unit_price:p.price,line_total:p.price*quantity};
    }
    const b=typeof item.builderId==='string'&&Object.hasOwn(BUILDERS,item.builderId)?BUILDERS[item.builderId]:null;
    const plan=b?.plans.find(p=>p.max===item.plan);
    if(!b||!plan||!Array.isArray(item.ingredients)||item.ingredients.length<1||item.ingredients.length>plan.max||
        new Set(item.ingredients).size!==item.ingredients.length||!item.ingredients.every(i=>b.ingredients.includes(i)))throw new InputError('Adicionais inválidos. Revise o lanche.');
    if(item.pressed===true&&!b.pressed)throw new InputError('Prensado não disponível para este item.');
    const pressed=item.pressed===true;
    const unit_price=plan.price+(pressed?200:0);
    return {builderId:item.builderId,name:b.name,category:'Personalizado',quantity,plan:plan.max,ingredients:b.ingredients.filter(i=>item.ingredients.includes(i)),pressed,notes:txt(item.notes,300,'Observação do item'),unit_price,line_total:unit_price*quantity};
  });
  const subtotal=items.reduce((n,i)=>n+i.line_total,0);
  if(subtotal>200000)throw new InputError('Pedido muito grande. Converse com a loja pelo WhatsApp.');
  let cash_given=null;
  if(body.payment==='Dinheiro'&&body.cash_given!=null){
    if(!Number.isSafeInteger(body.cash_given)||body.cash_given<subtotal+(mode==='Entrega'?100:0)||body.cash_given>1000000)throw new InputError('O valor para troco deve ser igual ou maior que o total e até R$ 10.000,00.');
    cash_given=body.cash_given;
  }
  const result={customer_name,phone,mode,address,payment:body.payment,notes:txt(body.notes,300,'Observações'),items,subtotal};
  if(cash_given!=null)result.cash_given=cash_given;
  return {...result,request_id:body.request_id,request_hash:crypto.createHash('sha256').update(JSON.stringify(result)).digest('hex')};
}
module.exports={validate,UUID,STAGES,NEXT,InputError};
