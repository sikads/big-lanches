const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const source=readFileSync(require.resolve('../public/painel.js'),'utf8');
const html=readFileSync(require.resolve('../public/painel.html'),'utf8');
test('Painel separa operação, finalizados, cancelados e faturamento',()=>{
 const start=source.indexOf('const viewTitles='),end=source.indexOf('function countLabel',start);
 const ctx=vm.createContext({});
 vm.runInContext(source.slice(start,end),ctx);
 const orders=['novo','confirmado','preparando','pronto','em_entrega','finalizado','cancelado'].map(status=>({status}));
 for(const [filter,expected] of [['active',5],['novo',1],['preparando',2],['pronto',1],['em_entrega',1],['finalizado',1],['cancelado',1]])assert.equal(orders.filter(o=>ctx.matchesFilter(o,filter)).length,expected);
 for(const view of ['orders','history','sales'])assert.ok(html.includes('data-view="'+view+'"'));
 const history=html.slice(html.indexOf('id="history-filters"'),html.indexOf('<label class="search">'));
 assert.ok(history.includes('data-filter="finalizado"'));assert.ok(history.includes('data-filter="cancelado"'));
 assert.ok(html.indexOf('id="sales-view"')<html.indexOf('id="sales-today-total"'));
});
