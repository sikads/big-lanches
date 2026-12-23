# Big Lanches — site, pedidos e painel da cozinha

O projeto mantém o cardápio e o design da Big Lanches, com 38 produtos e personalização de pães e pastéis. Agora os pedidos são registrados no Supabase e aparecem no painel; o cliente recebe um número e pode acompanhar o status ou conversar pelo WhatsApp. Entrega custa R$ 1,00; retirada não tem taxa. A taxa e o total são calculados no banco.

## 1. Hospedagem na Vercel

Extraia o ZIP e envie **o conteúdo da pasta big-lanches** ao GitHub. O arquivo vercel.json, package.json e as pastas public, api e lib devem ficar na raiz do repositório. Não envie .env.local nem credenciais.

1. Importe o repositório na Vercel (https://vercel.com/new) ou atualize o projeto Big Lanches existente.
2. Framework Preset: Other. O projeto usa Output Directory: public (já definido no vercel.json). Não precisa de Build Command especial. O npm instalará a dependência de geração de QR Code automaticamente (package.json e package-lock.json).
3. Antes de publicar, configure as variáveis em **Settings → Environment Variables**, no ambiente Production (e Preview, se desejar testar os previews).

| Nome | Valor |
| --- | --- |
| SUPABASE_URL | https://wiojtpdsrxtjzspqyewg.supabase.co |
| SUPABASE_SERVICE_ROLE_KEY | Chave secreta do Supabase: Settings → API Keys → Secret key (sb_secret_...) ou chave legada service_role |
| ADMIN_PASSWORD_HASH | Hash gerado interativamente por `npm run hash-password` (Scrypt com salt); nunca a senha original |
| SESSION_SECRET | Valor aleatório com 32 caracteres ou mais. Gere no terminal com openssl rand -hex 32 |
| PRINT_AGENT_KEY | Opcional; gere outro valor distinto com openssl rand -hex 32 se quiser a impressão automática Linux |

As chaves devem ficar **somente** nas variáveis de ambiente do servidor, nunca no HTML, JS público, GitHub ou mensagens. Não use a chave anon/publishable como chave secreta. As variáveis vazias impedem o funcionamento dos pedidos. Depois de salvar as variáveis, faça Deploy/Redeploy. Para finalidade comercial, utilize um plano da Vercel que permita esse uso.

**Atualização Pix e vendas:** a migração `supabase/pix_upgrade.sql` já foi aplicada no Supabase original da Big Lanches. Caso use outro projeto, execute a migração antes de publicar. Na versão 2.5, atualize a autenticação conforme a seção Segurança abaixo. O telefone recebedor foi confirmado pelo responsável; caso mude, configure `PIX_KEY` (telefone internacional, ex. +55...), `PIX_MERCHANT_NAME` e `PIX_MERCHANT_CITY` no servidor e faça redeploy. O Pix estático não comprova que o dinheiro entrou. Confira sempre o titular e valor no app bancário antes do primeiro uso. Não exponha credenciais.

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
- Pix: o pedido é registrado primeiro e recebe QR Code e Pix Copia e Cola pelo valor total, incluindo entrega. Chave confirmada: telefone da loja +55 86 99574-2472, Victor Melo (Miguel Alves). O código é gerado pelo próprio servidor conforme BR Code; nenhum serviço externo de QR recebe dados. A loja verifica o extrato bancário e só então clica em **Confirmar Pix recebido**. Não há webhook nem validação automática de crédito. Nos novos pedidos Pix, o prazo é de cinco minutos. Sem confirmação pela loja dentro desse prazo, o pedido expira no servidor e vai para Histórico → Cancelados como Expirado. O QR estático já copiado ainda poderá ser aceito pelo banco: confira pagamentos tardios manualmente. Pedidos de outros meios não têm cronômetro. Pedidos Pix antigos não são expirados retroativamente.
- Dinheiro: o cliente pode informar o valor para troco, que é validado pelo servidor e mostrado no painel e na comanda.
- Vendidos: o painel mostra quantidade e total dos pedidos finalizados no dia e nos últimos 7 dias (horário de Brasília), incluindo taxa de entrega. Não é um extrato bancário. Pedidos cancelados/ativos são excluídos. Pedidos finalizados antigos usam a última atualização como aproximação do horário de encerramento.
- Cartão: apenas escolha de pagamento (não há captura do cartão).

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

    npm ci
    npm run dev

Abra http://localhost:3000. O painel fica em http://localhost:3000/painel. Abrir index.html diretamente não permite enviar pedidos, pois o checkout usa a API.

Testes automatizados (sem tocar nos pedidos reais):

    npm ci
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

## Meus pedidos (versão 2.2)

O cliente acessa **Meus pedidos** pelo cabeçalho do site, inclusive no celular.
O histórico mostra os últimos 50 pedidos registrados nesse navegador, com número,
data/hora, itens, valor, modalidade, forma de pagamento e situação atual.
É possível filtrar os pedidos em andamento e encerrados, abrir os detalhes e
acompanhar o Pix (quando disponível). A tela atualiza pedidos ativos a cada 15 segundos
enquanto estiver aberta. O último pedido de versões anteriores é migrado, se estiver salvo.

O histórico guarda apenas resumos e IDs aleatórios no armazenamento local. O endpoint
`POST /api/orders?op=history` aceita até 50 IDs válidos, possui limite de requisições
e só retorna os respectivos resumos, sem nome, telefone, endereço, observações,
dados administrativos ou códigos de Pix. Não é possível recuperar pedidos usando apenas
o número exibido ao cliente. Não é necessário login, mas os pedidos não são sincronizados
entre aparelhos; apagar o armazenamento do navegador elimina o histórico local
(sem apagar os pedidos na loja). Nenhuma migração adicional é necessária para esta versão.


## Entrega e pagamento confirmado (versão 2.3)

Na cozinha, pedidos de entrega seguem o fluxo Novo → Confirmado → Em preparo →
Pronto → Saiu para entrega → Entregue. É possível confirmar e marcar pronto
diretamente como antes. A retirada pula a etapa de entrega. O painel tem filtro
e contador de pedidos em entrega; o cliente acompanha o status em Meus pedidos.
O pedido só entra nas vendas finalizadas depois da entrega ou retirada.
A confirmação do Pix continua manual: confira o crédito bancário antes de
confirmar. No cliente, depois da confirmação, o cronômetro, QR, Copia e Cola
e instruções são substituídos pela mensagem “Pagamento confirmado pela loja”.

Para uma instalação existente, aplique `supabase/entrega_upgrade.sql` no projeto
Supabase antes de publicar esta versão. O script preserva todos os pedidos e
não altera as tabelas de outros restaurantes.

Na instalação atual da Big Lanches, a migração de entrega já foi aplicada e
verificada; basta publicar os arquivos novos. Use o script apenas se estiver
configurando outra instalação ou se precisar reproduzir a atualização.


## Painel organizado por áreas (versão 2.4)

- **Pedidos:** operação da cozinha. Preserva Em andamento, Novos, Preparando,
  Prontos e Em entrega. Após sair para entrega, o botão Finalizar pedido conclui
  a entrega quando efetivamente recebida (Pix exige confirmação manual prévia).
- **Histórico:** abas Finalizados e Cancelados, com detalhes dos pedidos recentes
  carregados pelo painel. Ao finalizar, o painel abre diretamente Finalizados.
- **Vendidos:** faturamento de hoje e dos últimos sete dias, quantidade de pedidos
  e lista financeira compacta das vendas recentes. Cancelados não entram nas vendas.
- **Meus pedidos:** o cliente consulta Todos, Em andamento, Finalizados e Cancelados.

Não há nova alteração de banco de dados nesta versão; a migração de entrega da
versão 2.3 já foi aplicada à instalação atual da Big Lanches.


## Acesso a Meus pedidos no celular (2.4.1)

O histórico tem um botão de largura completa no cabeçalho fixo em telas de até
760 px, com o texto “Meus pedidos” e ícone de comanda. A opção também aparece no
menu mobile e continua acessível no rodapé. A sacola permanece independente.
Sem alterações no banco de dados.


## 2.5.0 — segurança do painel e vencimento Pix no servidor

**Antes de enviar o código ao GitHub**, aplique `supabase/security_pix_upgrade.sql` no Supabase (uma vez; preserva os dados). Depois, no terminal Linux dentro do projeto, execute:

```bash
npm run hash-password
```

Digite uma senha exclusiva de 12 ou mais caracteres duas vezes. Ela não aparece no terminal nem é gravada. Copie somente a linha iniciada por `scrypt-v1:`. Na Vercel → projeto Big Lanches → Settings → Environment Variables, crie `ADMIN_PASSWORD_HASH` como Sensitive, para Production. Preserve `SESSION_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` e a chave de impressão opcional. Só após salvar o hash, publique esta versão com os arquivos do ZIP na raiz do repositório. Teste o login; remova a variável antiga `ADMIN_PASSWORD` depois da troca e não reutilize senhas. Se o painel abrir em uma versão antiga, promova o último deploy correspondente ao novo commit, não redeploye o commit anterior.

O limite de login é 5 tentativas a cada 15 minutos por IP. Limites de abuso nos pedidos, acompanhamento, histórico, impressão e administração são persistidos no Supabase e não afetam o cronômetro do pagamento. A sessão administrativa é assinada, expira em 8 horas, usa cookie HttpOnly, Secure e SameSite Strict e é revogada no servidor ao sair. Trocar o hash ou SESSION_SECRET invalida as sessões. HTML do painel contém só a tela de login e a estrutura; todos os dados e ações de administração exigem sessão válida. Chaves e senhas permanecem no servidor; não há arquivo .env real na distribuição. Em produção o servidor exige HTTPS, não entrega mensagens internas nem logs de debug e usa CSP/HSTS.

Ao completar 5 minutos de um novo pedido Pix não confirmado, o servidor bloqueia a confirmação tardia e qualquer avanço pelo painel; o pedido aparece como Expirado no histórico. A expiração é sincronizada na consulta e o banco bloqueia atualizações concorrentes após o prazo. O Pix estático não é cancelado no sistema bancário; se um pagamento chegar tarde, a equipe deve verificar o extrato e combinar atendimento ou devolução. O cliente não precisa criar uma conta.

Teste local: `npm ci`, `npm test`, `npm audit --omit=dev`. Nunca compartilhe .env, senhas ou chaves. Ative 2FA no GitHub, Vercel e Supabase. 
