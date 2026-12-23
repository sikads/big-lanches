const {test}=require('node:test'),assert=require('node:assert/strict');
const {crc16,buildPayload,publicPix}=require('../lib/pix');
const jsQR=require('jsqr'),{PNG}=require('pngjs');
test('CRC16-CCITT e BR Code, com referência e centavos',()=>{
 assert.equal(crc16('123456789'),'29B1');
 const official='00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304';
 assert.equal(crc16(official),'1D3D');
 const payload=buildPayload({key:'+5500000000000',name:'Exemplo',city:'Miguel Alves'},1100,'BLTEST123');
 assert.ok(payload.includes('540511.00'));
 assert.ok(payload.includes('0509BLTEST123'));
 assert.equal(payload.slice(-4),crc16(payload.slice(0,-4)));
});
test('Pix expirado ou confirmado não devolve QR reutilizável',async()=>{
 const o={payment:'Pix',status:'novo',pix_payload:'TEST',created_at:new Date(Date.now()-301000).toISOString(),pix_expires_at:new Date(Date.now()-1000).toISOString(),pix_expired_at:new Date().toISOString()};
 const result=await publicPix(o);assert.equal(result.state,'expired');assert.equal(result.code,undefined);
 const paid=await publicPix({...o,pix_paid_at:new Date().toISOString()});assert.equal(paid.state,'confirmed');assert.equal(paid.qr,undefined);
 const cancelled=await publicPix({...o,status:'cancelado',pix_expired_at:null});assert.equal(cancelled.state,'closed');
 const code=buildPayload({key:'+5500000000000',name:'Exemplo',city:'Miguel Alves'},1100,'BLTEST123');
 const pending=await publicPix({...o,pix_payload:code,created_at:new Date().toISOString(),pix_expired_at:null,pix_expires_at:new Date(Date.now()+300000).toISOString()});assert.equal(pending.state,'pending');assert.match(pending.qr,/^data:image\/png;base64,/);
 const image=PNG.sync.read(Buffer.from(pending.qr.split(',')[1],'base64'));
 const decoded=jsQR(new Uint8ClampedArray(image.data),image.width,image.height);
 assert.equal(decoded?.data,code);
 assert.equal(pending.code,code);
});
