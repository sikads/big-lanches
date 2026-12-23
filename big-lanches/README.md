# Big Lanches — site e cardápio digital

Projeto estático em HTML, CSS e JavaScript, sem dependências externas ou etapa de build.

## Rodar localmente

Abra index.html em um navegador moderno ou, no Linux, execute na pasta do projeto:

    python3 -m http.server 8000

Acesse http://localhost:8000. Para testar o site no celular conectado à mesma rede, use o IP local do computador e a porta 8000.

## Publicar na Vercel

1. Extraia o ZIP e envie os arquivos da pasta big-lanches (index.html na raiz) a um novo repositório GitHub.
2. Na Vercel, importe o repositório em New Project.
3. Framework Preset: Other. Não é necessário instalar dependências nem configurar build command. Se a Vercel solicitar um Output Directory, selecione ".".
4. Faça o Deploy. O site não precisa de variáveis de ambiente.

## Organização

- index.html — navegação, seções, formulários, metadados SEO e ícones SVG.
- style.css — identidade visual, layout responsivo, fontes locais e animações.
- menu.js — catálogo, preços em centavos, contatos e configurações dos adicionais.
- app.js — busca, categorias, carrinho, personalização e geração da mensagem do WhatsApp.
- assets/ — imagens e fontes (licenças OFL inclusas).

## Informações e cuidados

O menu foi transcrito das imagens fornecidas. O WhatsApp informado no cardápio é (86) 99574-2472, Instagram @biglanches.malves. A imagem principal é uma ilustração fotográfica gerada; as imagens do cardápio são de materiais enviados. A marca tipográfica foi criada para harmonizar com o novo design. As opções de ingredientes permitem escolher até o limite contratado; é necessário selecionar pelo menos um. O pão prensado acrescenta R$ 2,00. Confira preços, horários, disponibilidade, modalidades de entrega, formas de pagamento e eventuais taxas com o estabelecimento antes de disponibilizar ao público.

O carrinho permanece no navegador via localStorage. A finalização abre o WhatsApp com o pedido preenchido; o cliente envia a mensagem manualmente e a loja confirma a compra, a entrega e o pagamento. Não há cobrança online, registro em banco de dados, painel de administração ou armazenamento remoto de informações. Os dados pessoais são enviados somente ao WhatsApp quando o cliente inicia a finalização. O site não publicou nada automaticamente.

## Localização e horário

R. Pacajús - Angelim, Miguel Alves - PI, CEP 64130-000. Código de localização: R493+MM Miguel Alves, Piauí. Abertura informada: 19h. Os dias de funcionamento e horário de fechamento não foram informados; por isso, devem ser consultados pelo WhatsApp. O link de rotas usa o código de localização informado.
