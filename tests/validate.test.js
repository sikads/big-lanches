const {test}=require('node:test'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const {validate}=require('../lib/validate');
const base=()=>({request_id:randomUUID(),name:'Cliente teste',phone:'(86) 99999-9999',mode:'Retirada',payment:'Pix',notes:'',items:[{productId:'big-0',quantity:1,price:1}]});
test('preços e nomes calculados pelo catálogo no servidor',()=>{
 const data=validate(base());assert.equal(data.subtotal,1500);assert.equal(data.items[0].name,'Carne de sol');
});
test('adicionais e prensado calculados do lado servidor',()=>{
 const input=base();input.items=[{builderId:'pao',plan:2,ingredients:['Frango','Cheddar'],pressed:true,quantity:2,price:1}];
 const data=validate(input);assert.equal(data.subtotal,2600);assert.equal(data.items[0].unit_price,1300);
});
test('rejeita adicional em excesso e prensado de pastel',()=>{
 const a=base();a.items=[{builderId:'pao',plan:2,ingredients:['Frango','Cheddar','Bacon'],quantity:1}];assert.throws(()=>validate(a));
 a.items=[{builderId:'pastel',plan:4,ingredients:['Frango'],pressed:true,quantity:1}];assert.throws(()=>validate(a));
});
test('rejeita quantidade e telefone inválidos, exige entrega com endereço',()=>{
 const a=base();a.items[0].quantity=-1;assert.throws(()=>validate(a));
 const b=base();b.phone='123';assert.throws(()=>validate(b));
 const c=base();c.mode='Entrega';assert.throws(()=>validate(c));
});
test('normaliza DDD e calcula hash idempotente',()=>{
 const p=base();p.phone='+55 (86) 99999-9999';const a=validate(p);assert.equal(a.phone,'86999999999');assert.equal(a.request_hash,validate(p).request_hash);
});
