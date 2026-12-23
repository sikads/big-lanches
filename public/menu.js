/* Produtos e preços transcritos dos cardápios fornecidos. Valores em centavos. */
const SHOP = { name: "Big Lanches", whatsapp: "5586995742472", instagram: "https://www.instagram.com/biglanches.malves/" };
const CATEGORIES = [
  {id:"pasteis", name:"Pastéis", title:"Crocância que dá gosto.", description:"Os clássicos que combinam com qualquer fome.", price:"R$ 10,00", image:"pastel-photo"},
  {id:"big", name:"Pastéis Big", title:"Recheio de respeito.", description:"Combinações caprichadas com sabores da casa.", price:"R$ 15,00", image:"pastel-photo"},
  {id:"especiais", name:"Especiais", title:"Uma escolha especial.", description:"Camarão, picanha e combinações para aproveitar.", price:"R$ 20,00", image:"pastel-photo"},
  {id:"doces", name:"Pastéis doces", title:"A melhor parte depois.", description:"Chocolate, frutas e clássicos doces.", price:"R$ 10,00", image:"sweet-photo"},
  {id:"hotdog", name:"Hot dogs", title:"Hot dog caprichado.", description:"Escolha o clássico ou a versão HotBig.", price:"A partir de R$ 10,00", image:"hotdog-photo"},
  {id:"batatas", name:"Batatas", title:"Pra dividir ou não.", description:"Porções simples, com cheddar ou Big.", price:"A partir de R$ 10,00", image:null},
  {id:"bebidas", name:"Bebidas", title:"Pra acompanhar.", description:"Sucos naturais de 400 ml e refrigerantes.", price:"A partir de R$ 6,00", image:null}
];
const groups = {
 pasteis:[["Carne",10],["Frango",10],["Frango com queijo",10],["Carne com queijo",10],["Frango cheddar",10],["Misto",10],["Calabresa com queijo",10],["Queijo coalho com mel",10],["Queijo coalho com geleia de pimenta",10]],
 big:[["Carne de sol",15,"Carne de sol, queijo coalho e cebola."],["Carne",15,"Carne moída, queijo mussarela, cheddar e cebola."],["Frango tradicional",15,"Frango, mussarela e catupiry."],["Frango com milho",15,"Frango, milho, cream cheese e mussarela."],["Frango cheddar",15,"Frango, cheddar, queijo, milho, bacon e cream cheese."],["Pizza",15,"Presunto, queijo, tomate, orégano e milho."],["Moda da casa",15,"Carne, frango, calabresa, cebola, mussarela, cheddar e bacon."],["Calabresa",15,"Calabresa, queijo, cebola e catupiry."]],
 especiais:[["Camarão 1",20,"Camarão, queijo coalho e catupiry."],["Camarão 2",20,"Camarão, cream cheese e mussarela."],["Picanha",20,"Picanha, cebola e queijo coalho."]],
 doces:[["Chocolate",10],["Chocolate com morango",10],["Romeu e Julieta",10],["Doce de leite com banana",10]],
 hotdog:[["Simples",10,"1 salsicha, molho de carne, queijo, milho, batata palha, bacon e ervilha."],["HotBig",25,"2 salsichas, molho de carne, queijo, milho, batata palha, ervilha, calabresa e bacon."]],
 batatas:[["Batata simples",10],["Batata com cheddar",15],["Batata Big",25,"Cheddar, bacon e calabresa."]],
 bebidas:[["Suco de maracujá",8,"Copo de 400 ml."],["Suco de acerola",6,"Copo de 400 ml."],["Suco de goiaba",6,"Copo de 400 ml."],["Suco de abacaxi",6,"Copo de 400 ml."],["Suco de cajá",6,"Copo de 400 ml."],["Coca-Cola lata",6],["Guaraná lata",6],["Coca-Cola 1 L",10],["Guaraná 1 L",10]]
};
const PRODUCTS = Object.entries(groups).flatMap(([category,items])=>items.map(([name,price,description=""],i)=>({id:category+"-"+i,category,name,price:price*100,description})));
const BASE_INGREDIENTS=["Queijo mussarela","Queijo coalho","Cheddar","Catupiry","Frango","Calabresa","Carne moída","Carne de sol","Milho","Cebola","Bacon","Presunto","Tomate","Geleia de pimenta","Mel","Cream cheese","Banana"];
const BUILDERS={
 pastel:{name:"Pastel personalizado",plans:[{max:4,price:1500},{max:6,price:2000}],ingredients:BASE_INGREDIENTS,pressed:false},
 pao:{name:"Pão personalizado",plans:[{max:2,price:1100},{max:4,price:1500},{max:6,price:2000}],ingredients:[...BASE_INGREDIENTS,"Batata palha","Salsicha","Molho de carne (molho do hot)"],pressed:true}
};

// O mesmo catálogo é usado pelo servidor para validar preços e adicionais.
if (typeof module !== "undefined" && module.exports) module.exports = { SHOP, CATEGORIES, PRODUCTS, BUILDERS };
