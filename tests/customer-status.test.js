const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const source=readFileSync(require.resolve('../public/app.js'),'utf8');
const html=readFileSync(require.resolve('../public/index.html'),'utf8');

test('Pix confirmado limpa instruções, cronômetro, código e QR sem esconder o status do pedido',()=>{
  const nodes=new Map();
  const node=id=>{
    if(!nodes.has(id)){
      const classes=new Set();
      nodes.set(id,{hidden:false,value:'',textContent:'',src:'',removeAttribute(name){delete this[name];},classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k)}});
    }
    return nodes.get(id);
  };
  for(const id of ['pix-section','pix-payment','pix-timer','pix-message','pix-heading','pix-code','pix-qr','pix-copy-status'])assert.ok(html.includes('id="'+id+'"'));
  const start=source.indexOf('function renderPix(order){'),end=source.indexOf('$("#copy-pix").addEventListener',start);
  assert.ok(start>=0&&end>start);
  let timerRunning=true;
  const ctx=vm.createContext({$:node,pixState:null,pixDeadline:0,stopPixTimer:()=>{timerRunning=false;},tickPix(){},expirePix(){},performance:{now:()=>0},setInterval:()=>{timerRunning=true;return 1;}});
  vm.runInContext(source.slice(start,end),ctx);
  node('#pix-code').value='codigo-antigo';node('#pix-qr').src='data:image/png;base64,antigo';node('#pix-copy-status').textContent='Código copiado';
  ctx.renderPix({payment:'Pix',pix:{state:'confirmed'},pix_confirmed:true});
  assert.equal(node('#pix-section').hidden,false);
  assert.equal(node('#pix-heading').hidden,true);
  assert.equal(node('#pix-payment').hidden,true);
  assert.equal(node('#pix-timer').hidden,true);
  assert.equal(node('#pix-code').value,'');
  assert.equal(node('#pix-qr').src,undefined);
  assert.equal(node('#pix-copy-status').textContent,'');
  assert.equal(node('#pix-message').textContent,'Pagamento confirmado pela loja');
  assert.equal(node('#pix-section').classList.contains('pix-paid'),true);
  assert.equal(timerRunning,false);
  ctx.renderPix({payment:'Pix',pix_confirmed:true,pix:null});
  assert.equal(node('#pix-heading').hidden,true);
  assert.equal(node('#pix-message').textContent,'Pagamento confirmado pela loja');
  const now=Date.now();
  ctx.renderPix({payment:'Pix',pix_confirmed:false,pix:{state:'pending',code:'novo',qr:'data:image/png;base64,bm92bw==',server_time:now,expires_at:new Date(now+300000).toISOString()}});
  assert.equal(node('#pix-heading').hidden,false);
  assert.equal(node('#pix-payment').hidden,false);
  assert.equal(node('#pix-timer').hidden,false);
  assert.equal(node('#pix-section').classList.contains('pix-paid'),false);
  assert.equal(timerRunning,true);
  ctx.renderPix({payment:'Dinheiro',pix:null});
  assert.equal(node('#pix-section').hidden,true);
  assert.equal(timerRunning,false);
});

test('Rótulos do cliente diferenciam entrega em trânsito de retirada e conclusão',()=>{
  const start=source.indexOf('const stateLabels='),end=source.indexOf('let receipt=',start);
  const ctx=vm.createContext({});
  vm.runInContext(source.slice(start,end)+'\nthis.customerStatus=customerStatus;',ctx);
  assert.equal(ctx.customerStatus({status:'em_entrega',mode:'Entrega'}),'Saiu para entrega');
  assert.equal(ctx.customerStatus({status:'finalizado',mode:'Entrega'}),'Entregue');
  assert.equal(ctx.customerStatus({status:'finalizado',mode:'Retirada'}),'Finalizado');
});

test('Histórico do cliente separa finalizados, cancelados e ativos',()=>{
 const start=source.indexOf('function matchesHistoryFilter('),end=source.indexOf('function renderHistory()',start);
 const ctx=vm.createContext({isClosedOrder:o=>['finalizado','cancelado'].includes(o.status)});
 vm.runInContext(source.slice(start,end),ctx);
 const orders=['novo','preparando','em_entrega','finalizado','cancelado'].map(status=>({status}));
 for(const [filter,expected] of [['all',5],['active',3],['finalized',1],['canceled',1]])assert.equal(orders.filter(o=>ctx.matchesHistoryFilter(o,filter)).length,expected);
});

test('Meus pedidos tem acesso mobile independente e nome completo',()=>{
 const css=readFileSync(require.resolve('../public/style.css'),'utf8');
 assert.match(html,/<button[^>]*class="mobile-orders-access"[^>]*data-open-orders[^>]*aria-controls="orders-dialog"[^>]*>.*?<span>Meus pedidos<\/span>/s);
 assert.match(html,/<button[^>]*class="mobile-menu-orders"[^>]*data-open-orders[^>]*>Meus pedidos<\/button>/s);
 assert.match(css,/@media\(max-width:760px\)\{[^]*?\.mobile-orders-access\{display:flex/);
 assert.match(source,/\$\$\("\[data-open-orders\]"\)\.forEach/);
});
