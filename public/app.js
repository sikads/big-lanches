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
function parseCash(value){
 const clean=String(value||"").trim().replace(/^R\$\s*/,"");
 if(!clean)return null;
 // Aceita tanto vírgula quanto ponto como separador decimal, sem arredondar centavos.
 if(!/^\d{1,5}([,.]\d{1,2})?$/.test(clean))return NaN;
 const [whole,decimal=""]=clean.replace(",",".").split(".");
 return Number(whole)*100+Number(decimal.padEnd(2,"0"));
}
function updateCash(){
 const isCash=checkout.elements.namedItem("payment").value==="Dinheiro";
 const isPix=checkout.elements.namedItem("payment").value==="Pix";
 $("#cash-field").hidden=!isCash;
 $("#cash-given").disabled=!isCash||submitting;
 $("#checkout-payment-hint").textContent=isPix?"Após enviar, você receberá o QR Code Pix e terá 5 minutos para pagar.":isCash?"Informe se precisa de troco.":"O pedido será enviado diretamente à cozinha.";
 if(!isCash)return;
 const cents=parseCash($("#cash-given").value),total=getTotal()+(new FormData(checkout).get("mode")==="Entrega"?100:0);
 $("#cash-change").textContent=cents===null?"Deixe vazio se for pagar o valor exato.":(!Number.isSafeInteger(cents)||cents<total||cents>1000000)?"Informe um valor igual ou maior que o total.":"Troco: "+money(cents-total);
}
function updateCheckoutTotal(){
 const isDelivery=new FormData(checkout).get("mode")==="Entrega";
 const fee=isDelivery?100:0;
 $("#delivery-fee-row").hidden=!isDelivery;
 $("#checkout-total").textContent=money(getTotal()+fee);updateCash();
}
checkout.elements.namedItem("name").maxLength=100;checkout.elements.namedItem("address").maxLength=300;checkout.elements.namedItem("notes").maxLength=300;$("#builder-form").elements.namedItem("notes").maxLength=300;
checkout.addEventListener("change",()=>{const delivery=new FormData(checkout).get("mode")==="Entrega";$("#address-field").hidden=!delivery;checkout.elements.namedItem("address").required=delivery;updateCheckoutTotal();});
// Pedidos são registrados no servidor ANTES de oferecer o contato pelo WhatsApp.
$("#cash-given").addEventListener("input",updateCash);
const stateLabels={novo:"Aguardando confirmação",confirmado:"Pedido confirmado",preparando:"Em preparo",pronto:"Pronto",em_entrega:"Saiu para entrega",finalizado:"Finalizado",cancelado:"Cancelado"};
const customerStatus=order=>order.pix_expired?"Pedido expirado":order.status==="finalizado"&&order.mode==="Entrega"?"Entregue":(stateLabels[order.status]||"Status indisponível");
let receipt=null,trackingTimer=null,submitting=false;
let pixDeadline=0,pixTimer=null,pixState=null;
function stopPixTimer(){clearInterval(pixTimer);pixTimer=null;}
function expirePix(){
 stopPixTimer();pixState="expired";
 $("#pix-timer").hidden=true;
 $("#pix-payment").hidden=true;$("#pix-code").value="";$("#pix-qr").removeAttribute("src");
 $("#pix-message").textContent="Pedido expirado. Não pague este código. Se já pagou, fale com a loja para conferir o recebimento.";
}
function tickPix(){
 if(pixState!=="pending")return;
 const seconds=Math.max(0,Math.ceil((pixDeadline-performance.now())/1000));
 $("#pix-timer").textContent=String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");
 if(seconds===0){expirePix();trackOrder();}
}
function renderPix(order){
 stopPixTimer();
 const section=$("#pix-section"),block=$("#pix-payment"),clock=$("#pix-timer"),message=$("#pix-message"),heading=$("#pix-heading"),pix=order.pix;
 section.hidden=order.payment!=="Pix";
 block.hidden=true;clock.hidden=true;heading.hidden=false;section.classList.remove("pix-paid");pixState=null;$("#pix-code").value="";$("#pix-qr").removeAttribute("src");$("#pix-copy-status").textContent="";
 if(section.hidden)return;
 if(pix?.state==="confirmed"||order.pix_confirmed===true){pixState="confirmed";heading.hidden=true;section.classList.add("pix-paid");message.textContent="Pagamento confirmado pela loja";return;}
 if(!pix){message.textContent="Atualizando dados de pagamento...";return;}
 pixState=pix.state;
 if(pix.state==="closed"){message.textContent="Pedido encerrado. Consulte a loja antes de realizar qualquer pagamento.";return;}
 if(pix.state==="unavailable"){message.textContent="QR Code indisponível para este pedido. Fale com a loja para combinar o Pix.";return;}
 if(pix.state==="expired"){clock.hidden=true;expirePix();return;}
 if(pix.state!=="pending"||!pix.code||!/^data:image\/png;base64,/.test(pix.qr||"")){message.textContent="Não foi possível carregar o Pix. Atualize o status.";return;}
 // O relógio usa o tempo do servidor e avança com relógio monotônico.
 const remaining=pix.expires_at?Math.max(0,new Date(pix.expires_at).getTime()-pix.server_time):null;
 pixDeadline=performance.now()+remaining;
 if(remaining===0){clock.hidden=true;expirePix();return;}
 block.hidden=false;clock.hidden=remaining===null;
 $("#pix-qr").src=pix.qr;$("#pix-code").value=pix.code;
 $("#pix-recipient").textContent=(pix.recipient?"Recebedor: "+pix.recipient+". ":"")+"Confira o nome do recebedor e o valor no aplicativo do banco antes de pagar.";
 message.textContent="Escaneie o QR Code ou copie o código e cole no aplicativo do seu banco. A loja confirma o recebimento manualmente.";
 if(remaining!==null){tickPix();if(pixState==="pending")pixTimer=setInterval(tickPix,250);}
}
$("#copy-pix").addEventListener("click",async()=>{
 const field=$("#pix-code"),code=field.value;
 if(pixState!=="pending"||!code)return;
 try{
  if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(code);
  else {field.focus();field.select();if(!document.execCommand("copy"))throw Error();}
  $("#pix-copy-status").textContent="Código copiado. Cole no aplicativo do banco.";
 }catch{field.focus();field.select();$("#pix-copy-status").textContent="Selecione e copie o código manualmente.";}
});
const recentKey="big-lanches-last-order-v1";
const attemptKey="big-lanches-attempt-v1";
const historyKey="big-lanches-order-history-v1",historyLimit=50;
const historyUUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isClosedOrder=order=>["finalizado","cancelado"].includes(order.status);
let orderHistory=[],historyFilter="all",historyTimer=null,historyLoading=false,historyStorageFailed=false,historyUnavailable=new Set();
function historySummary(order){
 if(!order||typeof order.id!=="string"||!historyUUID.test(order.id)||!Number.isSafeInteger(order.number))return null;
 // Armazena apenas resumo e identificador privado; nunca guarda dados pessoais ou QR/Pix.
 return {id:order.id,number:order.number,status:order.status,subtotal:order.subtotal,delivery_fee:order.delivery_fee,total:order.total,created_at:order.created_at,payment:order.payment,mode:order.mode,pix_confirmed:order.pix_confirmed===true,pix_expired:order.pix_expired===true,items:Array.isArray(order.items)?order.items.filter(i=>i&&typeof i.name==="string"&&Number.isInteger(i.quantity)).map(i=>({name:i.name,quantity:i.quantity})):[]};
}
function sortHistory(orders){return orders.sort((a,b)=>(Date.parse(b.created_at)||0)-(Date.parse(a.created_at)||0)||b.number-a.number).slice(0,historyLimit);}
function syncHistory(){
 try{
  const stored=JSON.parse(localStorage.getItem(historyKey)||"[]");
  if(Array.isArray(stored)){
   const merged=new Map(orderHistory.map(o=>[o.id,o]));
   for(const raw of stored){const order=historySummary(raw);if(order)merged.set(order.id,order);}
   orderHistory=sortHistory([...merged.values()]);
  }
 }catch{historyStorageFailed=true;}
}
function saveHistory(){
 try{localStorage.setItem(historyKey,JSON.stringify(orderHistory));historyStorageFailed=false;}catch{historyStorageFailed=true;}
}
function rememberOrders(orders){
 syncHistory();
 const merged=new Map(orderHistory.map(o=>[o.id,o]));
 for(const raw of orders){const order=historySummary(raw);if(order)merged.set(order.id,order);}
 orderHistory=sortHistory([...merged.values()]);saveHistory();
}
function rememberOrder(order){rememberOrders([order]);}
function formatOrderDate(value){
 const d=new Date(value);if(!Number.isFinite(d.getTime()))return "Data indisponível";
 return new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Sao_Paulo"}).format(d);
}
function itemText(items){return items.map(i=>i.quantity+" × "+i.name).join(" · ");}
function orderHistoryCard(order){
 const card=create("article","history-card"),top=create("div","history-card-top"),ident=create("div");
 const date=create("time","",formatOrderDate(order.created_at));if(Number.isFinite(Date.parse(order.created_at)))date.dateTime=order.created_at;
 ident.append(create("h3","","Pedido #"+String(order.number).padStart(4,"0")),date);
 const status=create("span","history-status",historyUnavailable.has(order.id)?"Não localizado":customerStatus(order));
 status.dataset.state=historyUnavailable.has(order.id)?"unknown":order.status;top.append(ident,status);card.append(top);
 if(order.items.length){
  const short=order.items.slice(0,4),more=order.items.length-short.length;
  card.append(create("p","history-items",itemText(short)+(more?" · +"+more+" "+(more===1?"item":"itens"):"")));
 }
 const paymentLabel=order.payment==="Pix"?(order.pix_confirmed?"Pagamento confirmado pela loja":order.pix_expired?"Pix expirado":"Pix aguardando conferência"):order.payment;
 card.append(create("p","history-payment",[order.mode,paymentLabel].filter(Boolean).join(" · ")));
 const bottom=create("div","history-card-bottom"),total=order.total??order.subtotal,detail=create("button","history-detail","Ver detalhes");
 detail.type="button";detail.setAttribute("aria-label","Ver detalhes do pedido "+order.number);detail.innerHTML+=" "+icon("chevron");
 detail.addEventListener("click",()=>{ $("#orders-dialog").close();openReceipt({...order,pix:null});trackOrder(); });
 bottom.append(create("strong","",Number.isFinite(total)?money(total):"—"),detail);card.append(bottom);
 return card;
}
function matchesHistoryFilter(order,filter){
 return filter==="all"||(filter==="finalized"?order.status==="finalizado":filter==="canceled"?order.status==="cancelado":!isClosedOrder(order));
}
function renderHistory(){
 const list=$("#orders-list"),visible=orderHistory.filter(o=>matchesHistoryFilter(o,historyFilter));
 list.replaceChildren();
 if(visible.length){visible.forEach(o=>list.append(orderHistoryCard(o)));return;}
 const empty=create("div","orders-empty");empty.innerHTML=icon("receipt");
 empty.append(create("h3","",orderHistory.length?"Nenhum pedido neste filtro":"Nenhum pedido ainda"),create("p","",orderHistory.length?"Escolha outro filtro para consultar seus pedidos.":"Quando finalizar uma compra, seu pedido aparecerá aqui."));
 if(!orderHistory.length){const btn=create("button","button button-red","Ver cardápio");btn.type="button";btn.addEventListener("click",()=>{$("#orders-dialog").close();$("#cardapio").scrollIntoView({behavior:"smooth"});});empty.append(btn);}
 list.append(empty);
}
function historyNote(message){$("#orders-sync").textContent=message+(historyStorageFailed?" O navegador não permitiu salvar o histórico; ele ficará disponível apenas nesta sessão.":"");}
async function refreshHistory(){
 if(historyLoading)return;syncHistory();
 const ids=orderHistory.map(o=>o.id);
 if(!ids.length){historyNote("");renderHistory();return;}
 historyLoading=true;$("#refresh-orders").disabled=true;historyNote("Atualizando pedidos...");
 try{
  const out=await callOrders("history",{ids});
  if(!Array.isArray(out.orders))throw Error();
  const returned=out.orders.filter(o=>ids.includes(o.id));
  const oldUnavailable=[...historyUnavailable].join(",");
  historyUnavailable=new Set(ids.filter(id=>!returned.some(o=>o.id===id)));
  const before=JSON.stringify(orderHistory);
  rememberOrders(returned);
  // Mantém o foco se uma atualização periódica não alterou as informações.
  if(before!==JSON.stringify(orderHistory)||oldUnavailable!==[...historyUnavailable].join(",")||!$("#orders-list").children.length)renderHistory();
  historyNote(historyUnavailable.size?"Alguns pedidos não foram localizados. Consulte a loja.":"Status atualizado agora.");
 }catch{historyNote("Não foi possível atualizar. Exibindo os últimos dados salvos.");}
 finally{historyLoading=false;$("#refresh-orders").disabled=false;}
}
function openHistory(){
 if(!$("#mobile-nav").hidden)closeMenu();
 if($("#receipt-dialog").open)$("#receipt-dialog").close();
 syncHistory();historyFilter="all";historyUnavailable.clear();
 $$("[data-orders-filter]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.ordersFilter==="all")));
 renderHistory();historyNote("");openDialog($("#orders-dialog"));refreshHistory();
 clearInterval(historyTimer);historyTimer=setInterval(()=>{if($("#orders-dialog").open&&orderHistory.some(o=>!isClosedOrder(o)))refreshHistory();},15000);
}
$$("[data-open-orders]").forEach(b=>b.addEventListener("click",openHistory));
$$("[data-orders-filter]").forEach(b=>b.addEventListener("click",()=>{
 historyFilter=b.dataset.ordersFilter;$$("[data-orders-filter]").forEach(btn=>btn.setAttribute("aria-pressed",String(btn===b)));renderHistory();
}));
$("#refresh-orders").addEventListener("click",refreshHistory);
$("#orders-dialog").addEventListener("close",()=>{if($("#orders-dialog").open)return;clearInterval(historyTimer);historyTimer=null;});
window.addEventListener("storage",e=>{if(e.key===historyKey&&$("#orders-dialog").open){syncHistory();renderHistory();refreshHistory();}});
syncHistory();
try{const last=JSON.parse(localStorage.getItem(recentKey)||"null");if(last?.id&&!orderHistory.some(o=>o.id===last.id))rememberOrder(last);if(!historyStorageFailed&&orderHistory.some(o=>o.id===last?.id))localStorage.removeItem(recentKey);}catch{}

async function callOrders(op,payload){
 const res=await fetch("/api/orders?op="+op,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),signal:AbortSignal.timeout(22000)});
 const out=await res.json().catch(()=>({}));
 if(!res.ok)throw new Error(out.error||"Não foi possível acessar o sistema de pedidos.");
 return out;
}
function updateReceipt(order){
 receipt=order;
 renderPix(order);
 $("#receipt-number").textContent="Pedido #"+String(order.number).padStart(4,"0");
 $("#receipt-status").textContent=customerStatus(order);
 $("#receipt-subtotal").textContent=money(order.subtotal);
 $("#receipt-fee-row").hidden=!(order.delivery_fee>0);
 $("#receipt-fee").textContent=money(order.delivery_fee||0);
 $("#receipt-total").textContent=money(order.total??order.subtotal);
 $("#receipt-message").textContent=order.pix_expired?"O prazo para pagamento terminou. O pedido expirou. Se já pagou, fale com a loja.":order.status==="cancelado"?"O pedido foi cancelado pela loja. Fale com a Big Lanches se precisar de ajuda.":order.status==="finalizado"?(order.mode==="Entrega"?"Seu pedido foi entregue. Obrigado pela preferência!":"Seu pedido foi finalizado. Obrigado pela preferência!"):order.status==="em_entrega"?"Seu pedido está a caminho do endereço informado.":order.status==="pronto"?(order.mode==="Entrega"?"Seu pedido está pronto e aguarda a saída para entrega.":"Seu pedido está pronto para retirada."):order.status==="novo"?"A cozinha ainda precisa confirmar o pedido. Você pode acompanhar o andamento nesta página.":"O status é atualizado pela cozinha.";
 $("#receipt-whatsapp").href="https://wa.me/"+SHOP.whatsapp+"?text="+encodeURIComponent("Olá, Big Lanches! Já registrei o pedido #"+String(order.number).padStart(4,"0")+" pelo site. Gostaria de confirmar os detalhes.");
 const itemList=$("#receipt-items");itemList.replaceChildren();
 const items=Array.isArray(order.items)?order.items:[];
 itemList.hidden=!items.length;
 items.forEach(i=>itemList.append(create("p","",i.quantity+" × "+i.name)));
 rememberOrder(order);
}
async function trackOrder(){
 if(!receipt||!$("#receipt-dialog").open)return;
 const id=receipt.id;
 try{const out=await callOrders("track",{id});if(receipt?.id===id&&$("#receipt-dialog").open)updateReceipt(out.order);}
 catch{ if(receipt?.id===id&&$("#receipt-dialog").open)$("#receipt-message").textContent="Não foi possível atualizar agora. O pedido registrado continua salvo; tente novamente."; }
}
function openReceipt(order){
 updateReceipt(order);
 openDialog($("#receipt-dialog"));
 clearInterval(trackingTimer);
 trackingTimer=setInterval(()=>{if($("#receipt-dialog").open&&!["finalizado","cancelado"].includes(receipt?.status))trackOrder();},15000);
}
$("#receipt-dialog").addEventListener("close",()=>{if($("#receipt-dialog").open)return;clearInterval(trackingTimer);trackingTimer=null;stopPixTimer();});
$("#refresh-status").addEventListener("click",trackOrder);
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
 const cash=data.get("payment")==="Dinheiro"?parseCash(data.get("cash")):null;
 const total=getTotal()+(data.get("mode")==="Entrega"?100:0);
 if(cash!==null&&(!Number.isSafeInteger(cash)||cash<total||cash>1000000)){error.textContent="Informe um valor de troco igual ou maior que o total (até R$ 10.000,00).";error.hidden=false;$("#cash-given").focus();return;}
 const payload={name:data.get("name").trim(),phone,mode:data.get("mode"),address:data.get("address").trim(),payment:data.get("payment"),cash_given:cash,notes:data.get("notes").trim(),items:cart.map(i=>({productId:i.productId,builderId:i.builderId,plan:i.plan,ingredients:i.ingredients,pressed:i.pressed,notes:i.notes,quantity:i.quantity}))};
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
 finally{lockControls.forEach(el=>el.disabled=false);cartDialog.removeEventListener("cancel",stopCancel);button.disabled=false;button.innerHTML=icon("bag")+" Enviar pedido à cozinha";submitting=false;updateCash();}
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
