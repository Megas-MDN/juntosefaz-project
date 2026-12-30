# Passo a passo

## 1. Preparar o ambiente (T1)

Requisitos: Git, Node.js 24 e Docker com Compose.

```bash
git clone <url-do-repositorio>
cd <pasta-do-repositorio>
npm ci
cp .env.example .env
openssl rand -hex 32   # execute duas vezes: JWT_SECRET e WEBHOOK_SECRET
```

Preencha também `SEED_ADMIN_PASSWORD`. Mantenha `PAYMENT_PROVIDER=fake` para trabalhar sem token.

## 2. Subir a aplicação (T1)

```bash
docker compose up -d --build --wait
curl http://localhost:3000/api/v1/health
```

O Compose sobe o banco, aplica as migrações, executa o seed e só então inicia a API e o site.

- Site: `http://localhost:5173`
- Documentação da API: `http://localhost:5173/api/docs`

Para desenvolver com recarga automática, pare os contêineres `api` e `web` e use dois terminais:

```bash
docker compose stop api web
npm run db:migrate && npm run db:seed
npm run dev:api
npm run dev:web
```

## 3. Fazer uma compra (T2 a T4)

O caminho mais rápido são os botões de avaliação, descritos no [README](../README.md#avaliação-rápida). Para fazer manualmente:

1. Crie uma conta de cliente e adicione livros ao carrinho.
2. Finalize o pedido e gere a cobrança Pix.
3. Em outra janela, entre como administrador e abra o pedido.
4. Use **Simular pagamento** e escolha aprovar.
5. Volte ao pedido do cliente: o status deve mudar para pago.

## 4. Usar o gateway de staging (T3.6)

1. Obtenha o token em <https://www.juntosefaz.com.br/gateway/conta>. Em 30/12/2026, a liberação exigia um pagamento de R$ 8,90.
2. No `.env`, preencha `GATEWAY_TOKEN` e use `PAYMENT_PROVIDER=juntosefaz`.
3. Recrie a API com `docker compose up -d api` e repita a compra.

Use somente dados fictícios. O código Pix retornado não pode ser pago.

## 5. Testar o webhook (T3.5)

```bash
npm run webhook:send -- --payment <id-no-gateway> --amount <centavos> --type payment.approved
```

Repita com o mesmo `--event-id` para verificar que o segundo envio não tem efeito.

## 6. Verificar a qualidade (T5)

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
```

`npm test` exige o PostgreSQL do Compose no ar e cria um banco temporário por arquivo de teste. O E2E exige a aplicação completa no ar e, na primeira vez, `npx playwright install chromium`. Ele cria contas, pedidos e um livro oculto no banco local. Nenhum teste usa o gateway real.

## 7. Publicar e entregar (T6 e T7)

1. Siga o [deploy na AWS](deploy-aws.md), se houver tempo.
2. Teste o README a partir de um clone limpo.
3. Confira que nenhum `.env` ou token está no histórico do Git.
4. Verifique o acesso dos avaliadores ao repositório.
5. Envie o e-mail até 31/12/2026, 23h59 (Brasília), com nome, repositório, stack, integração de pagamento, documentação, URL opcional e principais decisões.

## Problemas comuns

| Sintoma | O que verificar |
|---|---|
| API encerra ao iniciar | Variável obrigatória ausente no `.env` |
| Falha ao conectar no banco | `docker compose ps` e `DATABASE_URL` |
| Gateway responde 401 | Token ausente ou incorreto |
| Gateway responde 429 | Limite de 120 requisições por minuto por IP |
| Cobrança em `unknown` | Resultado incerto: encerre pelo admin e tente de novo |
