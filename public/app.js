"use strict";
const $=s=>document.querySelector(s);
const $$=s=>Array.from(document.querySelectorAll(s));
const money=cents=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(cents/100);
const normalize=s=>String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const icon=name=>'<svg aria-hidden="true"><use href="#i-'+name+'"/></svg>';
const create=(tag,cls,txt)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el;};
const storageKey="big-lanches-cart-v1";
let category="pasteis";
let query="";
let cart=[];
let builder=null;
let toastTimer;
const validQuantity=n=>Number.isInteger(n)&&n>0&&n<=99;
function restoreCart(){
 try{
  const data=JSON.parse(localStorage.getItem(storageKey)||"[]");
  if(!Array.isArray(data))return;
  cart=data.flatMap(item=>{
   if(!item||!validQuantity(item.quantity))return [];
   if(item.productId){const p=PRODUCTS.find(p=>p.id===item.productId);return p?[{...p,key:p.id,productId:p.id,quantity:item.quantity}]:[];}
   const config=BUILDERS[item.builderId];if(!config)return [];
   const plan=config.plans.find(p=>p.max===item.plan);
   if(!plan||!Array.isArray(item.ingredients)||item.ingredients.length<1||item.ingredients.length>plan.max||new Set(item.ingredients).size!==item.ingredients.length||!item.ingredients.every(i=>config.ingredients.includes(i)))return [];
   const ingredients=config.ingredients.filter(i=>item.ingredients.includes(i));
   const pressed=Boolean(item.pressed&&config.pressed),notes=typeof item.notes==="string"?item.notes.slice(0,300):"";
   return [customItem(item.builderId,plan,ingredients,pressed,notes,item.quantity)];
  });
 }catch{cart=[];}
}
function saveCart(){try{localStorage.setItem(storageKey,JSON.stringify(cart));}catch{/* Carrinho continua disponível nesta sessão. */}}
function showToast(message){const toast=$("#toast");toast.textContent=message;toast.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove("show"),2100);}
function getTotal(){return cart.reduce((sum,item)=>sum+item.price*item.quantity,0);}
function categoryName(id){return CATEGORIES.find(c=>c.id===id)?.name||"";}
function renderTabs(){
 const tabs=$("#category-tabs");tabs.replaceChildren();
 for(const c of [{id:"all",name:"Todos"},...CATEGORIES]){
  const b=create("button","",c.name);b.type="button";b.dataset.category=c.id;b.setAttribute("aria-pressed",String(category===c.id));b.addEventListener("click",()=>selectCategory(c.id));tabs.append(b);
 }
}
function selectCategory(id){
 category=id;query="";$("#search-input").value="";
 $$("#category-tabs button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.category===id)));
 const active=$("#category-tabs button[aria-pressed=true]");
 if(active&&active.parentElement.scrollWidth>active.parentElement.clientWidth)active.parentElement.scrollLeft=active.offsetLeft-active.parentElement.offsetLeft;
 renderProducts();
}
function renderFeature(){
 const c=CATEGORIES.find(c=>c.id===category);
 const image=$("#feature-image");
 image.className="menu-feature-image "+(c?.image||"");
 image.hidden=!c?.image;
 $("#feature-label").textContent=query?"RESULTADOS":(c?.name||"CARDÁPIO");
 $("#feature-title").textContent=query?"Encontre seu favorito.":(c?.title||"Todos os sabores.");
 $("#feature-description").textContent=query?"Busque pelo nome ou por um ingrediente.":(c?.description||"Do pastel clássico às porções e bebidas.");
 $("#feature-price").textContent=query?"":(c?.price||"Preços a partir de R$ 6,00");
}
function renderProducts(){
 renderFeature();
 const search=normalize(query.trim());
 const results=PRODUCTS.filter(p=>(search||category==="all"||p.category===category)&&(!search||normalize(p.name+" "+p.description+" "+categoryName(p.category)).includes(search)));
 $("#menu-result").textContent=results.length+" "+(results.length===1?"item encontrado":"itens no cardápio");
 const list=$("#product-list");list.replaceChildren();
 if(!results.length){list.append(create("p","empty-results","Nenhum item encontrado. Tente outro nome ou ingrediente."));return;}
 for(const p of results){
  const article=create("article","product-row"),info=create("div");
  if(category==="all"||search)info.append(create("p","product-category",categoryName(p.category)));
  info.append(create("h3","",p.name));
  if(p.description)info.append(create("p","",p.description));
  const bottom=create("div","product-bottom"),add=create("button","add-product");
  add.type="button";add.innerHTML=icon("plus");add.setAttribute("aria-label","Adicionar "+p.name+" ("+categoryName(p.category)+") ao pedido");add.addEventListener("click",()=>{addToCart({...p,key:p.id,productId:p.id,quantity:1});});
  bottom.append(create("strong","",money(p.price)),add);article.append(info,bottom);list.append(article);
 }
}
function addToCart(item){
 const existing=cart.find(i=>i.key===item.key);
 if(existing){if(existing.quantity>=99){showToast("Limite de 99 unidades por item.");return false;}existing.quantity++;}
 else cart.push(item);
 saveCart();renderCart();showToast(item.name+" adicionado ao pedido.");return true;
}
function updateQuantity(key,delta){const item=cart.find(i=>i.key===key);if(!item)return;item.quantity+=delta;if(item.quantity<1)cart=cart.filter(i=>i.key!==key);if(item.quantity>99)item.quantity=99;saveCart();renderCart();}
function removeItem(key){cart=cart.filter(i=>i.key!==key);saveCart();renderCart();}
function renderCart(){
 const number=cart.reduce((sum,item)=>sum+item.quantity,0);
 $$("[data-cart-count]").forEach(el=>el.textContent=number);
 $(".cart-trigger").setAttribute("aria-label","Meu pedido, "+number+" "+(number===1?"item":"itens"));
 $$("[data-cart-total]").forEach(el=>el.textContent=money(getTotal()));
 updateCheckoutTotal();
 $(".mobile-cart-bar").hidden=!number;
 const items=$("#cart-items");items.replaceChildren();
 $("#checkout-form").hidden=!number;$("#cart-summary").hidden=!number;
 if(!number){
  const empty=create("div","cart-empty");empty.innerHTML=icon("bag");
  empty.append(create("h3","","Sua sacola está vazia"),create("p","","Escolha seus sabores favoritos no cardápio."));
  const btn=create("button","button button-red","Ver cardápio");btn.type="button";btn.style.marginTop="18px";btn.addEventListener("click",()=>{$("#cart-dialog").close();$("#cardapio").scrollIntoView({behavior:"smooth"});});empty.append(btn);items.append(empty);return;
 }
 for(const item of cart){
  const row=create("article","cart-line"),left=create("div"),right=create("div");
  left.append(create("h3","",item.name));
  if(item.category)left.append(create("p","",categoryName(item.category)));
  if(item.ingredients)left.append(create("p","",item.ingredients.join(", ")+(item.pressed?". Prensado.":"")));
  if(item.notes)left.append(create("p","","Obs.: "+item.notes));
  const q=create("div","quantity");
  const minus=create("button"),plus=create("button");minus.type=plus.type="button";minus.innerHTML=icon("minus");plus.innerHTML=icon("plus");minus.setAttribute("aria-label","Diminuir quantidade de "+item.name);plus.setAttribute("aria-label","Aumentar quantidade de "+item.name);plus.disabled=item.quantity>=99;
  minus.addEventListener("click",()=>updateQuantity(item.key,-1));plus.addEventListener("click",()=>updateQuantity(item.key,1));q.append(minus,create("span","",item.quantity),plus);left.append(q);
  right.append(create("div","cart-line-total",money(item.price*item.quantity)));
  const remove=create("button","remove");remove.type="button";remove.innerHTML=icon("trash");remove.setAttribute("aria-label","Remover "+item.name);remove.addEventListener("click",()=>removeItem(item.key));right.append(remove);row.append(left,right);items.append(row);
 }
}
function openDialog(dialog){if(!dialog.open){dialog.showModal();document.body.style.overflow="hidden";}}
$$("dialog").forEach(dialog=>{
 dialog.addEventListener("close",()=>{if(!$$("dialog").some(d=>d.open))document.body.style.overflow="";});
 dialog.addEventListener("click",event=>{if(event.target===dialog){if(dialog.id==="cart-dialog"&&typeof submitting!=="undefined"&&submitting)return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});
});
$$("[data-open-cart]").forEach(btn=>btn.addEventListener("click",()=>openDialog($("#cart-dialog"))));
$$("[data-close]").forEach(btn=>btn.addEventListener("click",()=>$("#"+btn.dataset.close).close()));
function customItem(id,plan,ingredients,pressed,notes,quantity=1){
 const config=BUILDERS[id];return {key:"custom-"+JSON.stringify([id,plan.max,ingredients,pressed,notes]),builderId:id,name:config.name,plan:plan.max,ingredients,pressed,notes,price:plan.price+(pressed?200:0),quantity};
}
function renderBuilder(){
 const {config,plan,selected,pressed}=builder;
 $("#builder-title").textContent=config.name;
 $("#ingredient-count").textContent=selected.size+" / "+plan.max;
 $("#builder-hint").textContent="Escolha até "+plan.max+" adicionais. Selecione pelo menos um.";
 $("#builder-total").textContent=money(plan.price+(pressed?200:0));
 const planContainer=$("#builder-plans");planContainer.replaceChildren();
 config.plans.forEach(p=>{
  const label=create("label","plan"),input=create("input");input.type="radio";input.name="plan";input.value=p.max;input.checked=p.max===plan.max;
  input.addEventListener("change",()=>{builder.plan=p;if(builder.selected.size>p.max){builder.selected=new Set([...builder.selected].slice(0,p.max));}renderBuilder();});
  label.append(input,create("span","",p.max+" adicionais"),create("strong","",money(p.price)));planContainer.append(label);
 });
 const ingredientContainer=$("#ingredients");ingredientContainer.replaceChildren();
 config.ingredients.forEach(name=>{
  const label=create("label","ingredient"),input=create("input");input.type="checkbox";input.name="ingredient";input.value=name;input.checked=selected.has(name);input.disabled=!input.checked&&selected.size>=plan.max;
  input.addEventListener("change",()=>{
   if(input.checked&&builder.selected.size<builder.plan.max)builder.selected.add(name);
   else if(!input.checked)builder.selected.delete(name);
   // Atualiza as opções existentes, preservando o foco.
   $("#ingredient-count").textContent=builder.selected.size+" / "+builder.plan.max;
   $$('#ingredients input').forEach(i=>{i.checked=builder.selected.has(i.value);i.disabled=!i.checked&&builder.selected.size>=builder.plan.max;});
   $("#builder-form button[type=submit]").disabled=!builder.selected.size;
  });
  label.append(input,create("span","",name));ingredientContainer.append(label);
 });
 $("#pressed-field").hidden=!config.pressed;$("#pressed-field input").checked=pressed;
 $("#builder-form button[type=submit]").disabled=!selected.size;
}
function openBuilder(id){
 const config=BUILDERS[id];if(!config)return;$("#builder-form").reset();
 builder={id,config,plan:config.plans[0],selected:new Set(),pressed:false};renderBuilder();openDialog($("#builder-dialog"));
}
$$("[data-builder]").forEach(btn=>btn.addEventListener("click",()=>openBuilder(btn.dataset.builder)));
$("#pressed-field input").addEventListener("change",event=>{builder.pressed=event.target.checked;$("#builder-total").textContent=money(builder.plan.price+(builder.pressed?200:0));});
$("#builder-form").addEventListener("submit",event=>{
 event.preventDefault();if(!builder||!builder.selected.size||builder.selected.size>builder.plan.max)return;
 const ingredients=builder.config.ingredients.filter(i=>builder.selected.has(i));
 const notes=new FormData(event.currentTarget).get("notes").trim().slice(0,300);
 if(addToCart(customItem(builder.id,builder.plan,ingredients,builder.pressed,notes)))$("#builder-dialog").close();
});
const checkout=$("#checkout-form");
function updateCheckoutTotal(){
 const isDelivery=new FormData(checkout).get("mode")==="Entrega";
 const fee=isDelivery?100:0;
 $("#delivery-fee-row").hidden=!isDelivery;
 $("#checkout-total").textContent=money(getTotal()+fee);
}
checkout.elements.namedItem("name").maxLength=100;checkout.elements.namedItem("address").maxLength=300;checkout.elements.namedItem("notes").maxLength=300;$("#builder-form").elements.namedItem("notes").maxLength=300;
checkout.addEventListener("change",()=>{const delivery=new FormData(checkout).get("mode")==="Entrega";$("#address-field").hidden=!delivery;checkout.elements.namedItem("address").required=delivery;updateCheckoutTotal();});
// Pedidos são registrados no servidor ANTES de oferecer o contato pelo WhatsApp.
const stateLabels={novo:"Aguardando confirmação",confirmado:"Pedido confirmado",preparando:"Em preparo",pronto:"Pronto",finalizado:"Finalizado",cancelado:"Cancelado"};
let receipt=null,trackingTimer=null,submitting=false;
const recentKey="big-lanches-last-order-v1";
const attemptKey="big-lanches-attempt-v1";
async function callOrders(op,payload){
 const res=await fetch("/api/orders?op="+op,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),signal:AbortSignal.timeout(22000)});
 const out=await res.json().catch(()=>({}));
 if(!res.ok)throw new Error(out.error||"Não foi possível acessar o sistema de pedidos.");
 return out;
}
function updateReceipt(order){
 receipt=order;
 $("#receipt-number").textContent="Pedido #"+String(order.number).padStart(4,"0");
 $("#receipt-status").textContent=stateLabels[order.status]||"Aguardando confirmação";
 $("#receipt-subtotal").textContent=money(order.subtotal);
 $("#receipt-fee-row").hidden=!(order.delivery_fee>0);
 $("#receipt-fee").textContent=money(order.delivery_fee||0);
 $("#receipt-total").textContent=money(order.total??order.subtotal);
 $("#receipt-message").textContent=order.status==="cancelado"?"O pedido foi cancelado pela loja. Fale com a Big Lanches se precisar de ajuda.":order.status==="finalizado"?"Seu pedido foi finalizado. Obrigado pela preferência!":order.status==="novo"?"A cozinha ainda precisa confirmar o pedido. Você pode acompanhar o andamento nesta página.":"O status é atualizado pela cozinha. O pagamento será combinado com a loja.";
 $("#receipt-whatsapp").href="https://wa.me/"+SHOP.whatsapp+"?text="+encodeURIComponent("Olá, Big Lanches! Já registrei o pedido #"+String(order.number).padStart(4,"0")+" pelo site. Gostaria de confirmar os detalhes.");
 $("#last-order").hidden=false;
 try{localStorage.setItem(recentKey,JSON.stringify(order));}catch{}
}
async function trackOrder(){
 if(!receipt)return;
 try{const out=await callOrders("track",{id:receipt.id});updateReceipt(out.order);}
 catch{ $("#receipt-message").textContent="Não foi possível atualizar agora. O pedido registrado continua salvo; tente novamente."; }
}
function openReceipt(order){
 updateReceipt(order);
 openDialog($("#receipt-dialog"));
 clearInterval(trackingTimer);
 trackingTimer=setInterval(()=>{if($("#receipt-dialog").open&&!["finalizado","cancelado"].includes(receipt?.status))trackOrder();},15000);
}
$("#receipt-dialog").addEventListener("close",()=>{clearInterval(trackingTimer);trackingTimer=null;});
$("#refresh-status").addEventListener("click",trackOrder);
$("#last-order").addEventListener("click",()=>{if(receipt){openReceipt(receipt);trackOrder();}});
try{const last=JSON.parse(localStorage.getItem(recentKey)||"null");if(last?.id&&last.number!=null){receipt=last;$("#last-order").hidden=false;}}catch{}
async function requestId(payload){
 const data=new TextEncoder().encode(JSON.stringify(payload));
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)),b=>b.toString(16).padStart(2,"0")).join("");
 try{const old=JSON.parse(sessionStorage.getItem(attemptKey)||"null");if(old?.hash===hash&&old.id)return old.id;}catch{}
 const id=crypto.randomUUID();
 try{sessionStorage.setItem(attemptKey,JSON.stringify({hash,id}));}catch{}
 return id;
}
checkout.addEventListener("submit",async event=>{
 event.preventDefault();if(submitting||!cart.length||!checkout.reportValidity())return;
 const data=new FormData(checkout),phone=data.get("phone").replace(/\D/g,"");
 const error=$("#checkout-error");error.hidden=true;
 if(!data.get("name").trim()){checkout.elements.namedItem("name").focus();showToast("Informe seu nome.");return;}
 if(!/^\d{10,11}$/.test(phone)&&!/^55\d{10,11}$/.test(phone)){checkout.elements.namedItem("phone").focus();error.textContent="Informe um WhatsApp válido com DDD.";error.hidden=false;return;}
 if(data.get("mode")==="Entrega"&&!data.get("address").trim()){checkout.elements.namedItem("address").focus();showToast("Informe o endereço.");return;}
 const payload={name:data.get("name").trim(),phone,mode:data.get("mode"),address:data.get("address").trim(),payment:data.get("payment"),notes:data.get("notes").trim(),items:cart.map(i=>({productId:i.productId,builderId:i.builderId,plan:i.plan,ingredients:i.ingredients,pressed:i.pressed,notes:i.notes,quantity:i.quantity}))};
 const button=$("#send-order");
 submitting=true;button.disabled=true;button.textContent="Enviando pedido...";
 // Não permite que os itens sejam modificados durante a gravação.
 const cartDialog=$("#cart-dialog");
 const lockControls=Array.from(cartDialog.querySelectorAll("button,input,select,textarea")).filter(el=>el!==button&&!el.disabled);
 lockControls.forEach(el=>el.disabled=true);
 function stopCancel(e){e.preventDefault();}
 cartDialog.addEventListener("cancel",stopCancel);
 try{
  payload.request_id=await requestId(payload);
  const result=await callOrders("submit",payload);
  if(!result.order?.id||result.order.number==null)throw new Error("Confirmação do pedido não recebida.");
  cart=[];saveCart();renderCart();checkout.reset();$("#address-field").hidden=true;checkout.elements.namedItem("address").required=false;updateCheckoutTotal();
  try{sessionStorage.removeItem(attemptKey);}catch{}
  cartDialog.close();openReceipt(result.order);
 }catch(e){error.textContent=(e.message||"Falha ao enviar.")+" Seu carrinho foi mantido. Tente novamente com os mesmos dados.";error.hidden=false;}
 finally{lockControls.forEach(el=>el.disabled=false);cartDialog.removeEventListener("cancel",stopCancel);button.disabled=false;button.innerHTML=icon("bag")+" Enviar pedido à cozinha";submitting=false;}
});
$("#search-input").addEventListener("input",event=>{query=event.target.value;if(query.trim()){category="all";$$("#category-tabs button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.category==="all")));}renderProducts();});
$$("[data-jump]").forEach(a=>a.addEventListener("click",()=>selectCategory(a.dataset.jump)));
const mobileToggle=$(".mobile-toggle"),mobileNav=$("#mobile-nav");
function closeMenu(){mobileNav.hidden=true;mobileToggle.setAttribute("aria-expanded","false");mobileToggle.setAttribute("aria-label","Abrir menu");mobileToggle.innerHTML=icon("menu");}
mobileToggle.addEventListener("click",()=>{if(!mobileNav.hidden){closeMenu();return;}mobileNav.hidden=false;mobileToggle.setAttribute("aria-expanded","true");mobileToggle.setAttribute("aria-label","Fechar menu");mobileToggle.innerHTML=icon("close");});
$$("#mobile-nav a").forEach(a=>a.addEventListener("click",closeMenu));
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!mobileNav.hidden)closeMenu();});
window.addEventListener("resize",()=>{if(window.innerWidth>760)closeMenu();});
if("IntersectionObserver"in window&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches){
 document.documentElement.classList.add("js");
 const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add("visible");observer.unobserve(entry.target);}}),{threshold:.08});
 $$(".reveal").forEach(el=>observer.observe(el));
}else $$(".reveal").forEach(el=>el.classList.add("visible"));
$("#year").textContent=new Date().getFullYear();
restoreCart();renderTabs();renderProducts();renderCart();
