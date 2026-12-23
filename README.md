# Big Lanches — site, pedidos e painel da cozinha

O projeto mantém o cardápio e o design da Big Lanches, com 38 produtos e personalização de pães e pastéis. Agora os pedidos são registrados no Supabase e aparecem no painel; o cliente recebe um número e pode acompanhar o status ou conversar pelo WhatsApp. Entrega custa R$ 1,00; retirada não tem taxa. A taxa e o total são calculados no banco.

## 1. Hospedagem na Vercel

Extraia o ZIP e envie **o conteúdo da pasta big-lanches** ao GitHub. O arquivo vercel.json, package.json e as pastas public, api e lib devem ficar na raiz do repositório. Não envie .env.local nem credenciais.

1. Importe o repositório na Vercel (https://vercel.com/new) ou atualize o projeto Big Lanches existente.
2. Framework Preset: Other. O projeto usa Output Directory: public (já definido no vercel.json). Não precisa de Build Command especial nem instalar bibliotecas.
3. Antes de publicar, configure as variáveis em **Settings → Environment Variables**, no ambiente Production (e Preview, se desejar testar os previews).

| Nome | Valor |
| --- | --- |
| SUPABASE_URL | https://wiojtpdsrxtjzspqyewg.supabase.co |
| SUPABASE_SERVICE_ROLE_KEY | Chave secreta do Supabase: Settings → API Keys → Secret key (sb_secret_...) ou chave legada service_role |
| ADMIN_PASSWORD | Uma senha exclusiva com pelo menos 12 caracteres |
| SESSION_SECRET | Valor aleatório com 32 caracteres ou mais. Gere no terminal com openssl rand -hex 32 |
| PRINT_AGENT_KEY | Opcional; gere outro valor distinto com openssl rand -hex 32 se quiser a impressão automática Linux |

As chaves devem ficar **somente** nas variáveis de ambiente do servidor, nunca no HTML, JS público, GitHub ou mensagens. Não use a chave anon/publishable como chave secreta. As variáveis vazias impedem o funcionamento dos pedidos. Depois de salvar as variáveis, faça Deploy/Redeploy. Para finalidade comercial, utilize um plano da Vercel que permita esse uso.

A página do cliente é a raiz do seu endereço (por exemplo, https://SEU-PROJETO.vercel.app). A página da cozinha é o MESMO endereço com /painel no final. Não precisa hospedar duas vezes.

## 2. Banco de dados

As tabelas exclusivas `public.big_lanches_orders` e `public.big_lanches_rate_limits` já foram criadas no projeto Supabase wiojtpdsrxtjzspqyewg e verificadas. Não foi necessário modificar as tabelas de outros restaurantes. O arquivo `supabase/big_lanches.sql` está incluído para referência ou instalação em outro projeto; se usar outro projeto, ajuste SUPABASE_URL.

O servidor valida produtos, preços, quantidade e adicionais. A taxa de entrega de R$ 1,00 é fixa, calculada diretamente no banco; retirada custa R$ 0. Há um identificador idempotente para evitar a duplicação de pedidos em retentativas. O acesso direto às tabelas por visitantes não é permitido (RLS e revogação de grants). A senha do painel e a chave secreta ficam no servidor.

## 3. Fluxo operacional

- Cliente escolhe produtos e informa nome, WhatsApp, retirada ou entrega e preferência de pagamento.
- O sistema grava o pedido e mostra número, subtotal, taxa de entrega e total.
- O painel da cozinha atualiza automaticamente a cada 8 segundos enquanto estiver aberto e visível. Clique em **Ativar som** para alertas de novos pedidos.
- Confirme o pedido, inicie o preparo, marque como pronto e finalize. Se necessário, cancele.
- O cliente acompanha o status pelo botão de acompanhamento (no rodapé, no mesmo navegador) ou imediatamente após o pedido. O WhatsApp é uma opção para falar com a loja sobre o pedido já registrado, sem precisar enviar outro pedido.
- Histórico do painel: finalizados/cancelados dos últimos 7 dias (até 250 registros). Os pedidos continuam no banco; planeje política de retenção de dados pessoais.
- O pagamento é somente uma preferência; não há cobrança automática de Pix/cartão.

## 4. Impressão manual

No computador da cozinha, instale a impressora térmica e configure a fila do sistema. No painel, clique em **Imprimir comanda** e escolha sua impressora e papel de 58 mm ou 80 mm nas configurações do navegador. Após conferir que a comanda saiu, clique em **Marcar impressa**. Uma reserva evita que o agente automático pegue um pedido durante impressão manual. Se a impressão foi cancelada, clique em **Reenviar à fila** após verificar se nenhuma via saiu.

## 5. Impressão automática opcional — Linux com CUPS

Esta função requer um computador ligado e conectado à impressora, ao site pela internet e com Python 3. Não há comunicação direta da Vercel para uma impressora na rede local.

1. Instale o driver do fabricante e verifique se a impressora funciona pelo Linux. Configure largura e papel no driver.
2. No terminal, rode `lpstat -p` para ver o nome da fila.
3. Configure PRINT_AGENT_KEY na Vercel e faça redeploy.
4. Extraia o ZIP no computador da cozinha. Abra um terminal dentro do projeto e execute:

    python3 cozinha/imprimir.py

O programa pedirá o endereço HTTPS publicado, a chave do agente (entrada oculta) e o nome da impressora. Para impressora de 58 mm, rode `BIG_LANCHES_WIDTH=32 python3 cozinha/imprimir.py`. Em 80 mm o padrão são 42 caracteres por linha.

Mantenha o programa aberto. A impressão automática ocorre depois de **Confirmar pedido** no painel. A fila reserva atomicamente cada comanda; dois agentes não devem imprimir o mesmo pedido simultaneamente. Se o programa cair após reservar a comanda, confira a impressora e libere manualmente a fila pelo painel. Não há reimpressão automática de estado incerto, para evitar duplicatas. O CUPS aceita a comanda, mas o programa não consegue detectar se há papel ou se a impressão física terminou. Teste com o modelo real da impressora antes da abertura ao público; este agente foi preparado para Linux/CUPS, não Windows.

## 6. Teste local

Use Node.js 22 ou superior. Para testar a integração real, copie .env.example para .env.local e preencha as variáveis (não envie esse arquivo ao GitHub). Execute:

    npm run dev

Abra http://localhost:3000. O painel fica em http://localhost:3000/painel. Abrir index.html diretamente não permite enviar pedidos, pois o checkout usa a API.

Testes automatizados (sem tocar nos pedidos reais):

    npm test

O banco real foi validado com operações temporárias revertidas: taxa de entrega, retirada, reserva de comanda e controle de tentativas. O navegador também foi verificado com um banco simulado. A integração hospedada dependerá das variáveis da Vercel e ainda deve ser testada.

## Estrutura

- public/index.html — site do cliente
- public/style.css, app.js, menu.js — estilos, funcionalidades e catálogo
- public/painel.html, painel.css, painel.js — painel da cozinha
- api/orders.mjs e lib/ — API serverless protegida, regras de preços, sessões e integração
- supabase/big_lanches.sql — estrutura do banco
- cozinha/imprimir.py — agente de impressão local opcional
- tests/ — testes de validação e API
- vercel.json — configuração de publicação
- .env.example — exemplo de variáveis, sem segredos

## Informações da loja

Big Lanches — R. Pacajús, Angelim, Miguel Alves - PI, CEP 64130-000. Abertura informada: 19h. WhatsApp (86) 99574-2472. Instagram @biglanches.malves. As imagens ilustrativas e os preços vieram do projeto original e dos materiais enviados.
