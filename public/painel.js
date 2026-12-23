'use strict';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const money=n=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(n/100);
const icon=n=>'<svg aria-hidden="true"><use href="#i-'+n+'"/></svg>';
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const labels={novo:'Novo',confirmado:'Confirmado',preparando:'Em preparo',pronto:'Pronto',em_entrega:'Saiu para entrega',finalizado:'Finalizado',cancelado:'Cancelado'};
const printLabels={pending:'Aguardando impressão',printing:'Reservada pelo agente; confira a impressora',printed:'Marcada como impressa',error:'Falha na impressão — verificar'};
const transitions={novo:['confirmado','cancelado'],confirmado:['preparando','pronto','cancelado'],preparando:['pronto','cancelado'],pronto:['em_entrega','finalizado','cancelado'],em_entrega:['finalizado','cancelado'],finalizado:[],cancelado:[]};
const buttons={confirmado:'Confirmar pedido',preparando:'Iniciar preparo',pronto:'Marcar pronto',em_entrega:'Saiu para entrega',finalizado:'Finalizar pedido',cancelado:'Cancelar'};
let orders=[],view='orders',filter='active',seen=null,timer=null,polling=false,signedIn=false,audioCtx=null,mutating=false,currentPrint=null,mutationVersion=0;
const number=o=>'#'+String(o.number).padStart(4,'0');
const date=o=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(o.created_at));
async function api(op,body){
 const res=await fetch('/api/orders?op='+op,{method:body===undefined?'GET':'POST',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(20000)});
 const data=await res.json().catch(()=>({}));
 if(!res.ok){const error=new Error(data.error||'Serviço indisponível.');error.status=res.status;throw error;}
 return data;
}
function setError(msg){const e=$('#panel-error');e.hidden=!msg;e.textContent=msg||'';}
function setNotice(msg){const e=$('#panel-notice');e.hidden=!msg;e.textContent=msg||'';}
const viewTitles={active:'Pedidos em andamento',novo:'Novos pedidos',preparando:'Pedidos em preparo',pronto:'Pedidos prontos',em_entrega:'Pedidos em entrega',finalizado:'Pedidos finalizados',cancelado:'Pedidos cancelados'};
const finished=o=>['finalizado','cancelado'].includes(o.status);
function matchesFilter(o,value){return value==='active'?!finished(o):value==='preparando'?['confirmado','preparando'].includes(o.status):o.status===value;}
function countLabel(n){return n+' '+(n===1?'pedido':'pedidos');}
function selectView(next,selected,keepNotice=false){
 view=next;filter=selected||(next==='history'?'finalizado':'active');
 $('#panel-title').textContent={orders:'Pedidos',history:'Histórico',sales:'Vendidos'}[view];$('#sound').hidden=view!=='orders';
 $$('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));
 $$('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===filter)));
 $('#order-view').hidden=view==='sales';$('#sales-view').hidden=view!=='sales';$('#operations-metrics').hidden=view!=='orders';
 $('#filters').hidden=view!=='orders';$('#history-filters').hidden=view!=='history';
 $('#search').value='';if(!keepNotice)setNotice('');
 render();
}
function loginView(){
 signedIn=false;mutationVersion++;setNotice('');clearInterval(timer);timer=null;seen=null;orders=[];$('#order-list').replaceChildren();$('#dashboard').hidden=true;$('#login-section').hidden=false;$('#logout').hidden=true;
}
function dashboard(){
 signedIn=true;$('#login-section').hidden=true;$('#dashboard').hidden=false;$('#logout').hidden=false;selectView('orders');poll();clearInterval(timer);timer=setInterval(()=>{if(!document.hidden)poll();},8000);
}
$('#login-form').addEventListener('submit',async event=>{
 event.preventDefault();const btn=$('#login-button');btn.disabled=true;btn.textContent='Entrando...';$('#login-error').hidden=true;
 try{await api('login',{password:$('#password').value});$('#password').value='';dashboard();}
 catch(e){$('#login-error').textContent=e.message;$('#login-error').hidden=false;}
 finally{btn.disabled=false;btn.textContent='Entrar no painel';}
});
$('#logout').addEventListener('click',async()=>{try{await api('logout',{});loginView();}catch(e){setError('Não foi possível sair. Tente novamente.');}});
function beep(){
 if(!audioCtx||audioCtx.state!=='running')return;
 for(let i=0;i<3;i++){
  const osc=audioCtx.createOscillator(),gain=audioCtx.createGain();osc.type='sine';osc.frequency.value=i===1?740:520;gain.gain.value=.09;
  osc.connect(gain).connect(audioCtx.destination);osc.start(audioCtx.currentTime+i*.22);osc.stop(audioCtx.currentTime+i*.22+.16);
 }
}
$('#sound').addEventListener('click',async()=>{
 try{
  if(audioCtx){await audioCtx.close();audioCtx=null;$('#sound').innerHTML=icon('bell')+' Ativar som';return;}
  audioCtx=new (window.AudioContext||window.webkitAudioContext)();await audioCtx.resume();beep();$('#sound').innerHTML=icon('bell')+' Som ativado';
 }catch{setError('Som indisponível neste navegador.');}
});
async function poll(){
 if(polling||!signedIn||mutating)return;polling=true;const version=mutationVersion;
 try{
  const data=await api('list');if(!signedIn||version!==mutationVersion)return;
  const fresh=Array.isArray(data.orders)?data.orders:[];
  const sales=data.sales||{};
  $('#sales-today-total').textContent=money(Number(sales.today_total||0));$('#sales-today-count').textContent=Number(sales.today_count||0)+(Number(sales.today_count||0)===1?' pedido':' pedidos');
  $('#sales-week-total').textContent=money(Number(sales.week_total||0));$('#sales-week-count').textContent=Number(sales.week_count||0)+(Number(sales.week_count||0)===1?' pedido':' pedidos');
  if(seen){const newOrders=fresh.filter(o=>o.status==='novo'&&!seen.has(o.id));if(newOrders.length)beep();}
  seen=new Set(fresh.map(o=>o.id));orders=fresh;setError('');
  $('#connection').textContent='Conectado · Atualizado às '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'America/Sao_Paulo'});
  render();
 }catch(e){if(e.status===401){loginView();$('#login-error').textContent='Sessão expirada. Entre novamente.';$('#login-error').hidden=false;}else{$('#connection').textContent='Sem conexão · Últimos pedidos carregados';setError(e.message+' O painel tenta reconectar automaticamente.');}}
 finally{polling=false;if(signedIn&&!mutating&&version!==mutationVersion)queueMicrotask(poll);}
}
function action(label,fn,cls='',symbol=''){const b=el('button',cls);b.type='button';if(symbol)b.innerHTML=icon(symbol);b.append(document.createTextNode(label));b.addEventListener('click',fn);return b;}
async function mutate(op,data){
 if(mutating)return;mutating=true;mutationVersion++;
 setNotice('');
 try{
  const res=await api(op,data);orders=orders.map(o=>o.id===res.order.id?res.order:o);
  if(op==='status'&&res.order.status==='finalizado'){
   selectView('history','finalizado',true);setNotice('Pedido '+number(res.order)+' finalizado.');window.scrollTo(0,0);
  }else render();
  setError('');
 }
 catch(e){if(e.status===401){loginView();return;}setError(e.message);}
 finally{mutating=false;poll();}
}
function setStatus(o,to){if(to==='cancelado'&&!window.confirm('Cancelar '+number(o)+'?'))return;mutate('status',{id:o.id,from:o.status,to});}
function printState(o,to){
 if(to==='pending'&&o.print_state==='printing'&&!window.confirm('A comanda pode já ter sido enviada à impressora. Confira antes de liberar outra impressão. Reenviar mesmo assim?'))return;
 if(to==='pending'&&o.print_state==='printed'&&!window.confirm('A comanda já foi marcada como impressa. Deseja solicitar outra impressão?'))return;
 mutate('print-state',{id:o.id,from:o.print_state,to});
}
function renderSales(){
 const sold=orders.filter(o=>o.status==='finalizado').sort((a,b)=>Date.parse(b.finalized_at||b.updated_at||b.created_at)-Date.parse(a.finalized_at||a.updated_at||a.created_at));
 $('#sales-list-count').textContent=countLabel(sold.length)+' · últimos 7 dias';
 const list=$('#sales-ledger');list.replaceChildren();
 if(!sold.length){list.append(el('p','sales-empty','Nenhum pedido finalizado no período.'));return;}
 const table=el('table','sales-table'),head=el('thead'),headers=el('tr');
 for(const label of ['Pedido','Finalizado em','Pagamento','Total']){const th=el('th','',label);th.scope='col';headers.append(th);}
 head.append(headers);const body=el('tbody');
 for(const order of sold){
  const row=el('tr');
  const values=[number(order),date({created_at:order.finalized_at||order.updated_at||order.created_at}),order.payment,money(order.total??order.subtotal)];
  values.forEach((value,i)=>{const td=el('td','',value);td.dataset.label=['Pedido','Finalizado em','Pagamento','Total'][i];row.append(td);});body.append(row);
 }
 table.append(head,body);list.append(table);
}
function render(){
 if(view==='sales'){renderSales();return;}
 const active=orders.filter(o=>!finished(o));
 $('#metric-new').textContent=active.filter(o=>o.status==='novo').length;
 $('#metric-prep').textContent=active.filter(o=>['confirmado','preparando'].includes(o.status)).length;
 $('#metric-ready').textContent=active.filter(o=>o.status==='pronto').length;
 $('#metric-delivery').textContent=active.filter(o=>o.status==='em_entrega').length;
 $('#metric-total').textContent=money(active.reduce((s,o)=>s+(o.total??o.subtotal),0));
 const q=$('#search').value.trim().toLowerCase();
 const results=orders.filter(o=>matchesFilter(o,filter)&&(!q||(number(o)+' '+o.customer_name+' '+o.phone).toLowerCase().includes(q)));
 if(view==='history')results.sort((a,b)=>Date.parse(b.finalized_at||b.updated_at||b.created_at)-Date.parse(a.finalized_at||a.updated_at||a.created_at));
 $('#list-title').textContent=viewTitles[filter]||'Pedidos';
 $('#list-count').textContent=countLabel(results.length)+(view==='history'?' · últimos 7 dias':'');
 const list=$('#order-list');list.replaceChildren();
 if(!results.length){const empty=el('div','empty');empty.innerHTML=icon('bag');empty.append(el('h2','','Nenhum pedido por aqui'),el('p','',q?'Tente buscar outro nome ou número.':filter==='finalizado'?'Os pedidos concluídos aparecem aqui.':filter==='cancelado'?'Os pedidos cancelados aparecem aqui.':'Os pedidos do site aparecem automaticamente.'));list.append(empty);return;}
 for(const o of results){
  const card=el('article','order-card');card.dataset.status=o.status;
  const top=el('div','order-top'),left=el('div'),time=el('time','',date(o));time.dateTime=o.created_at;
  left.append(el('h2','',number(o)),time);if(o.status==='finalizado')left.append(el('p','completion-date','Finalizado em '+date({created_at:o.finalized_at||o.updated_at||o.created_at})));top.append(left,el('span','status '+o.status,o.pix_expired_at?'Expirado':o.status==='finalizado'&&o.mode==='Entrega'?'Entregue':(labels[o.status]||o.status)));
  const body=el('div','order-body'),customer=el('div','customer');
  customer.append(el('h3','',o.customer_name),el('p','',o.mode+(o.address?' · '+o.address:'')),el('p','','Pagamento: '+o.payment));
  if(o.payment==='Dinheiro')customer.append(el('p','cash-status',o.cash_given!=null?'Troco para '+money(o.cash_given)+' · Devolver '+money(o.cash_given-(o.total??o.subtotal)):'Sem troco solicitado'));
  if(o.payment==='Pix'){
   customer.append(el('p',o.pix_paid_at?'pix-confirmed':'pix-pending',o.pix_paid_at?'Pagamento confirmado pela loja':o.pix_expired_at?'Pix expirado — confira pagamentos tardios':'Pix aguardando conferência'));
   if(o.pix_txid)customer.append(el('p','pix-reference','Ref. Pix: '+o.pix_txid));
  }
  const contact=el('a','','WhatsApp do cliente · '+o.phone);contact.href='https://wa.me/55'+o.phone;contact.target='_blank';contact.rel='noopener noreferrer';customer.append(contact);
  const items=el('div','item-list');
  for(const i of o.items){const row=el('div','item'),detail=el('div');detail.append(el('strong','',i.quantity+'x '+i.name+(i.category?' · '+i.category:'')));if(i.ingredients)detail.append(el('p','item-detail',i.ingredients.join(', ')+(i.pressed?' · Prensado':'')));if(i.notes)detail.append(el('p','item-detail','Obs.: '+i.notes));row.append(detail,el('span','',money(i.line_total)));items.append(row);}
  body.append(customer,items);if(o.notes)body.append(el('p','order-note','Obs. do pedido: '+o.notes));
  const total=el('div','subtotal');total.append(el('span','','Total do pedido'),el('strong','',money(o.total??o.subtotal)));if(o.delivery_fee>0)body.append(el('p','print-status','Itens: '+money(o.subtotal)+' · Entrega: '+money(o.delivery_fee)));body.append(total,el('p','print-status',printLabels[o.print_state]||'Impressão'));
  const actions=el('div','order-actions');
  if(o.payment==='Pix'&&!o.pix_paid_at&&o.status!=='cancelado')actions.append(action('Confirmar Pix recebido',()=>{if(window.confirm('Confirme somente após verificar o crédito de '+money(o.total??o.subtotal)+' na conta bancária. Já recebeu?'))mutate('confirm-pix',{id:o.id});},'pix-confirm-button'));
  for(const next of transitions[o.status]||[]){
   if(o.payment==='Pix'&&!o.pix_paid_at&&next!=='cancelado')continue;
   if(next==='em_entrega'&&o.mode!=='Entrega')continue;
   if(next==='finalizado'&&o.status==='pronto'&&o.mode==='Entrega')continue;
   const label=buttons[next];
   actions.append(action(label,()=>setStatus(o,next),next==='cancelado'?'cancel':'primary'));
  }
  if(!o.pix_expired_at&&(o.payment!=='Pix'||o.pix_paid_at))actions.append(action('Imprimir comanda',()=>printTicket(o),'','print'));
  if(!['cancelado','finalizado'].includes(o.status)){
   if(o.print_state!=='printed')actions.append(action('Marcar impressa',()=>printState(o,'printed')));
   if(o.print_state!=='pending')actions.append(action('Reenviar à fila',()=>printState(o,'pending')));
  }
  card.append(top,body,actions);list.append(card);
 }
}
async function printTicket(o){
 if(mutating)return;
 if(o.print_state==="printing"){if(!window.confirm("Esta comanda está reservada ou em impressão. Verifique se já saiu antes de imprimir outra via. Continuar?"))return;}
 else if(o.print_state==="printed"){if(!window.confirm("Esta comanda já foi marcada como impressa. Imprimir uma cópia?"))return;}
 else if(!["cancelado","finalizado"].includes(o.status)){
  mutating=true;
  try{const result=await api("print-state",{id:o.id,from:o.print_state,to:"printing"});orders=orders.map(x=>x.id===o.id?result.order:x);o=result.order;render();}
  catch(e){setError(e.message);return;}
  finally{mutating=false;}
 }
 const area=$('#print-area');area.replaceChildren();
 area.append(el('h1','','BIG LANCHES'),el('h2','','COMANDA '+number(o)),el('p','',date(o)),el('div','ticket-rule'),el('p','','Cliente: '+o.customer_name),el('p','','Telefone: '+o.phone),el('p','',o.mode+(o.address?' — '+o.address:'')),el('div','ticket-rule'));
 for(const i of o.items){area.append(el('p','ticket-item',i.quantity+'x '+i.name+' ('+i.category+')\n'+(i.ingredients?i.ingredients.join(', ')+(i.pressed?' / Prensado':'')+'\n':'')+(i.notes?'Obs.: '+i.notes+'\n':'')+money(i.line_total)));}
 area.append(el('div','ticket-rule'),el('p','','SUBTOTAL: '+money(o.subtotal)));if(o.delivery_fee>0)area.append(el('p','','ENTREGA: '+money(o.delivery_fee)));area.append(el('p','','TOTAL: '+money(o.total??o.subtotal)),el('p','','Pagamento: '+o.payment));
 if(o.payment==='Pix')area.append(el('p','',o.pix_paid_at?'PIX CONFIRMADO':'PIX A CONFERIR'));
 if(o.payment==='Dinheiro')area.append(el('p','',o.cash_given!=null?'TROCO PARA: '+money(o.cash_given)+' · DEVOLVER: '+money(o.cash_given-(o.total??o.subtotal)):'SEM TROCO SOLICITADO'));
 if(o.notes)area.append(el('p','','OBS.: '+o.notes));

 window.print(); // A impressão do navegador não confirma a saída na impressora.
}
$$('[data-view]').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.view!==view)selectView(b.dataset.view);}));
 $$('[data-filter]').forEach(b=>b.addEventListener('click',()=>{filter=b.dataset.filter;$$('[data-filter]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));setNotice('');render();}));
$('#search').addEventListener('input',render);
$('#refresh').addEventListener('click',poll);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll();});
api('session').then(d=>{if(d.ok)dashboard();}).catch(e=>{if(e.status!==401){$('#login-error').textContent='Sistema indisponível. Verifique a configuração ou tente novamente.';$('#login-error').hidden=false;}});
