'use strict';
// BR Code Pix estático. A loja confere o crédito no banco; o QR não confirma o pagamento.
const QRCode=require('qrcode');
const PIX_WINDOW_MS=5*60*1000;
const defaults={key:'+5586995742472',name:'Victor Melo',city:'Miguel Alves'};
function tlv(id,value){
  const n=Buffer.byteLength(value,'utf8');
  if(n<1||n>99)throw Error('Campo BR Code inválido');
  return id+String(n).padStart(2,'0')+value;
}
function crc16(value){
  let crc=0xffff;
  for(const byte of Buffer.from(value,'utf8')){
    crc^=byte<<8;
    for(let i=0;i<8;i++)crc=((crc<<1)^((crc&0x8000)?0x1021:0))&0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4,'0');
}
function formatLabel(value,max){
  const s=value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9 .,'&-]/g,' ').replace(/\s+/g,' ').trim().toUpperCase().slice(0,max).trim();
  if(!s)throw Error('Nome ou cidade Pix inválidos');
  return s;
}
function config(){
  const key=(process.env.PIX_KEY??defaults.key).trim();
  const name=formatLabel(process.env.PIX_MERCHANT_NAME??defaults.name,25);
  const city=formatLabel(process.env.PIX_MERCHANT_CITY??defaults.city,15);
  // Telefone no formato E.164, CPF/CNPJ sem pontuação, e-mail ou EVP.
  if(key.length>77||!(/^[+]55\d{10,11}$/.test(key)||/^\d{11}$|^\d{14}$/.test(key)||/^[\x21-\x7e]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(key)||/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(key)))throw Error('Chave Pix inválida');
  return {key,name,city};
}
function buildPayload({key,name,city},cents,txid){
  if(!Number.isSafeInteger(cents)||cents<1||cents>99999999||!/^([A-Za-z0-9]{1,25}|\*\*\*)$/.test(txid))throw Error('Valor/ID Pix inválido');
  const amount=(cents/100).toFixed(2);
  const base=tlv('00','01')+tlv('26',tlv('00','br.gov.bcb.pix')+tlv('01',key))+tlv('52','0000')+tlv('53','986')+tlv('54',amount)+tlv('58','BR')+tlv('59',formatLabel(name,25))+tlv('60',formatLabel(city,15))+tlv('62',tlv('05',txid))+'6304';
  return base+crc16(base);
}
function orderPix(order){
  if(order.payment!=='Pix')return {};
  const txid='BL'+order.request_id.replace(/-/g,'').slice(0,23).toUpperCase();
  const total=order.subtotal+(order.mode==='Entrega'?100:0);
  const pix_payload=buildPayload(config(),total,txid);
  return {pix_payload,pix_txid:txid,pix_expires_at:new Date(Date.now()+PIX_WINDOW_MS).toISOString()};
}
function readField(payload,id){
  for(let i=0;i+4<=payload.length;){
    const tag=payload.slice(i,i+2),length=Number(payload.slice(i+2,i+4));
    if(!Number.isInteger(length)||length<1||i+4+length>payload.length)break;
    if(tag===id)return payload.slice(i+4,i+4+length);
    i+=4+length;
  }
  return null;
}
async function publicPix(o){
  if(o.payment!=='Pix')return null;
  if(o.pix_paid_at)return {state:'confirmed',paid_at:o.pix_paid_at};
  if(o.pix_expired_at)return {state:'expired'};
  if(['cancelado','finalizado'].includes(o.status))return {state:'closed'};
  if(!o.pix_payload)return {state:'unavailable'};
  const expire=o.pix_expires_at?Date.parse(o.pix_expires_at):null,now=Date.now();
  if(expire!==null&&(!Number.isFinite(expire)||now>=expire))return {state:'expired'};
  const qr=await QRCode.toDataURL(o.pix_payload,{errorCorrectionLevel:'M',margin:4,width:320,color:{dark:'#000000',light:'#ffffff'}});
  return {state:'pending',code:o.pix_payload,qr,recipient:readField(o.pix_payload,'59'),txid:o.pix_txid,expires_at:expire===null?null:new Date(expire).toISOString(),server_time:now};
}
module.exports={crc16,buildPayload,orderPix,publicPix,PIX_WINDOW_MS};
