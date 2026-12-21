# CNH no Seu Ritmo: checkout com Mercado Pago

Venda do guia com o Checkout Pro do Mercado Pago, entrega automática dos arquivos e evento de compra na Meta. Node 20+, funções da Vercel e uma dependência (nodemailer, para o envio pelo Gmail).

## Começar

1. Descompacte, abra a pasta na sua IDE e rode `npm install`.
2. Preencha o arquivo `.env` (o `.env.example` explica cada linha). No computador, use `SITE_URL=http://localhost:3000`.
3. Para rodar no seu computador: `npm run dev`. O site abre em http://localhost:3000.
4. Para conferir o pacote antes do deploy: `npm run build`.
5. Para colocar no ar, cadastre as mesmas variáveis na Vercel e faça o deploy (passo a passo abaixo). O Mercado Pago precisa de um endereço público para avisar as vendas, então o teste completo do webhook é feito com o site já na Vercel.

## Como funciona

1. A página (`public/index.html`) busca os preços em `/api/config` e mostra os 4 pacotes.
2. O botão chama `/api/checkout`, que cria a preferência no Mercado Pago e manda o comprador para o pagamento.
3. Quando o pagamento é aprovado, o Mercado Pago avisa `/api/webhook`. O código consulta o pagamento na API, confere status, valor e pacote, manda o e-mail com os links (pelo seu Gmail) e o evento de compra para a Meta (API de Conversões).
4. O comprador volta para `public/obrigado.html`, que consulta `/api/pedido`, mostra os links e dispara o evento de compra no pixel, com o mesmo ID do evento do servidor para a Meta contar uma vez só.
5. `/api/download` só entrega o arquivo se o link estiver assinado, dentro do prazo, fizer parte do pacote comprado e o pagamento ainda estiver aprovado. Pagamento estornado deixa de baixar.

Os arquivos vendidos ficam em `private/` e nunca são públicos.

## Pacotes e preços

Ficam em `lib/config.js`. Guia R$ 47 no lançamento e R$ 67 depois de `LAUNCH_ENDS_AT`. Planilha +R$ 9,90, simulado +R$ 19,90, completo +R$ 24,90.

## Passo a passo para colocar no ar

1. **Mercado Pago:** em Suas integrações, crie uma aplicação (produto Checkout Pro). Pegue primeiro as credenciais de teste.
2. **Vercel:** importe esta pasta como projeto (Framework Preset "Other"; o comando de build `npm run build` e a pasta de saída `public` já estão no `vercel.json`). Coloque as variáveis do `.env.example`. No ar, `SITE_URL` deve ser o endereço público, sem barra no fim. Para testar, use o Access Token de teste.
3. **Webhook:** no Mercado Pago, em Webhooks > Configurar notificações, coloque `https://SEU-SITE/api/webhook`, marque o evento Pagamentos e copie a assinatura secreta para `MP_WEBHOOK_SECRET`.
4. **Gmail:** na conta Google que vai enviar, ative a verificação em duas etapas e crie uma "senha de app" (Conta Google > Segurança > Senhas de app). Coloque o e-mail em `GMAIL_USER` e a senha de 16 letras em `GMAIL_APP_PASSWORD`. O Google limita quantos e-mails uma conta comum envia por dia; se as vendas passarem de algumas centenas por dia, use uma conta do Google Workspace.
5. **Meta:** coloque o ID do pixel e gere o token da API de Conversões no Gerenciador de Eventos. Use `META_TEST_EVENT_CODE` para ver os eventos chegando na aba Testar eventos.
6. **Teste de ponta a ponta** com as contas de teste do Mercado Pago (comprador e vendedor de teste): compra aprovada, recusada e Pix pendente. Confira o e-mail, a página de obrigado, o download e os eventos na Meta.
7. **Produção:** troque para o Access Token de produção, apague `META_TEST_EVENT_CODE` e defina `LAUNCH_ENDS_AT` com a data real do fim do lançamento.

## Testes

```
npm test
```

Os testes simulam o Mercado Pago e o Gmail: preços, preferência, assinatura do webhook, links assinados, página de obrigado e download.

## Pontos de atenção

- A assinatura do webhook segue o formato `id:<data.id>;request-id:<x-request-id>;ts:<ts>;` com HMAC-SHA256. Se o Mercado Pago recusar no teste, confira o formato na documentação de Webhooks deles. Mesmo assim, nenhum arquivo é liberado sem o pagamento aprovado na API.
- Sem Upstash/Vercel KV, o comprador pode raramente receber o e-mail duas vezes.
- Reembolso da garantia: faça pelo painel do Mercado Pago. O download para de funcionar quando o pagamento é estornado.
- O texto de privacidade e os termos de compra da página ainda precisam ser escritos antes de publicar.
