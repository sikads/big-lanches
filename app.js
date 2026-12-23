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
 dialog.addEventListener("click",event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});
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
checkout.elements.namedItem("name").maxLength=100;checkout.elements.namedItem("address").maxLength=300;checkout.elements.namedItem("notes").maxLength=300;$("#builder-form").elements.namedItem("notes").maxLength=300;
checkout.addEventListener("change",()=>{const delivery=new FormData(checkout).get("mode")==="Entrega";$("#address-field").hidden=!delivery;checkout.elements.namedItem("address").required=delivery;});
function orderMessage(data){
 const lines=["Olá, Big Lanches! Gostaria de fazer um pedido:",""];
 for(const item of cart){
  lines.push(item.quantity+"x "+item.name+(item.category?" ("+categoryName(item.category)+")":"")+" — "+money(item.price*item.quantity));
  if(item.ingredients)lines.push("  Adicionais: "+item.ingredients.join(", ")+(item.pressed?" | Prensado":""));
  if(item.notes)lines.push("  Observação: "+item.notes);
 }
 lines.push("","Subtotal: "+money(getTotal()),"Nome: "+data.get("name").trim(),"Recebimento: "+data.get("mode"));
 if(data.get("mode")==="Entrega")lines.push("Endereço: "+data.get("address").trim());
 lines.push("Preferência de pagamento: "+data.get("payment"));if(data.get("notes").trim())lines.push("Observações: "+data.get("notes").trim());
 lines.push("","Por favor, confirme a disponibilidade, o valor final e a forma de recebimento. Obrigado!");
 return lines.join("\n");
}
checkout.addEventListener("submit",event=>{
 event.preventDefault();if(!cart.length||!checkout.reportValidity())return;
 const data=new FormData(checkout);
 if(!data.get("name").trim()){checkout.elements.namedItem("name").focus();showToast("Informe seu nome.");return;}
 if(data.get("mode")==="Entrega"&&!data.get("address").trim()){checkout.elements.namedItem("address").focus();showToast("Informe o endereço.");return;}
 // O WhatsApp abre a conversa com a mensagem preenchida. O cliente confirma o envio.
 window.location.href="https://wa.me/"+SHOP.whatsapp+"?text="+encodeURIComponent(orderMessage(data));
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
