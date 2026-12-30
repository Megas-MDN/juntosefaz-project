# Estante: pedidos e pagamentos

Livraria web com catálogo, carrinho, pedidos e checkout Pix em ambiente de testes, feita para o desafio técnico de Full Stack Sênior. O foco é a confiabilidade do fluxo de pagamento: total calculado no servidor, idempotência e tratamento explícito de resultados incertos.

> **Os pagamentos são simulados.** O padrão é um gateway falso local. O adaptador da Juntos Se Faz está implementado e testado contra um servidor que reproduz a documentação pública, mas **não foi validado no sandbox real**, porque a liberação do token exige pagamento.

**Demonstração:** <https://livraria.megas.uno> (temporária, na AWS). Siga a [avaliação rápida](#avaliação-rápida). A documentação da API está em <https://livraria.megas.uno/api/docs/>.

## Como executar

Requisitos: Docker com Compose, Node.js 24 e Git.

```bash
npm ci
cp .env.example .env
# Preencha JWT_SECRET, WEBHOOK_SECRET e SEED_ADMIN_PASSWORD: openssl rand -hex 32
docker compose up -d --build --wait
```

| Endereço | Conteúdo |
|---|---|
| <http://localhost:5173> | Aplicação |
| <http://localhost:5173/api/docs> | Documentação da API |
| <http://localhost:5173/api/v1/health> | Health check |

As migrações e o seed rodam automaticamente. O administrador usa `SEED_ADMIN_EMAIL` e `SEED_ADMIN_PASSWORD` do `.env`. O roteiro completo está no [passo a passo](docs/passo-a-passo.md).

## Avaliação rápida

Com `DEMO_MODE=true`, que é o valor do `.env.example`, dá para percorrer tudo só com cliques:

1. Adicione um livro ao carrinho e abra o carrinho.
2. Clique em **Entrar para finalizar** e em **Entrar como cliente**.
3. Finalize o pedido e gere o Pix.
4. Clique em **Continuar como admin** e simule a aprovação ou a recusa.
5. Clique em **Ver como cliente** para conferir o resultado.

| Perfil | E-mail | Senha |
|---|---|---|
| Cliente | `cliente@estante.test` | `demo-cliente-2026` |
| Administrador | `admin-demo@estante.test` | `demo-admin-2026` |

Essas senhas são públicas de propósito. Com `DEMO_MODE=false`, as contas não são criadas e o login delas é recusado.

## Testes

```bash
npm run lint
npm run typecheck
npm test                          # exige o PostgreSQL do Compose
npx playwright install chromium   # só na primeira vez
npm run test:e2e                  # exige a aplicação no ar
```

| Risco | Onde é testado |
|---|---|
| Valores manipulados e pedidos duplicados | `apps/api/test/orders-payments.test.ts` |
| Cobrança duplicada, timeout e resultado incerto | `apps/api/test/orders-payments.test.ts` |
| Webhook falso, antigo, repetido ou com valor errado | `apps/api/test/orders-payments.test.ts` |
| Respostas inválidas do gateway | `apps/api/test/juntosefaz-provider.test.ts` |
| Acesso administrativo, sessão e CSRF | `apps/api/test/auth-books.test.ts` |
| Compra completa no navegador | `e2e/compra.spec.ts` |

## Stack e arquitetura

React, Vite, TanStack Query, Node.js, Express, TypeScript, PostgreSQL, Drizzle, Zod, Vitest, Playwright, Docker Compose, Caddy, GitHub Actions e AWS (EC2, RDS, ECR, Systems Manager e CloudWatch).

É um monólito modular: rota, serviço e banco separados por domínio, com o gateway atrás da interface `PaymentProvider`.

| Documento | Conteúdo |
|---|---|
| [Arquitetura](docs/arquitetura.md) | Componentes, modelo de dados, estados, API e fluxos |
| [ADRs](docs/adr/README.md) | Decisões, alternativas e consequências |
| [Deploy na AWS](docs/deploy-aws.md) | Infraestrutura, publicação, segredos e rollback |
| [Tarefas](docs/TASKS.md) | O que está pronto e o que falta |

## Integração de pagamento

1. A API grava a cobrança antes de chamar o gateway, com timeout de 8 segundos.
2. A resposta só é aceita se ID, valor, referência, status e ambiente conferirem.
3. Um administrador simula o desfecho, e o backend confirma com o gateway antes de marcar o pedido como pago.
4. Sem resposta confiável, a cobrança fica `unknown` e nunca é repetida automaticamente.

Para usar o gateway, defina `PAYMENT_PROVIDER=juntosefaz` e `GATEWAY_TOKEN` no `.env`.

## Configuração

| Variável | Uso |
|---|---|
| `DATABASE_URL` | PostgreSQL; o Compose substitui pelo endereço interno |
| `APP_ORIGIN` | Origem aceita em operações de escrita |
| `JWT_SECRET`, `WEBHOOK_SECRET` | Segredos com pelo menos 32 caracteres |
| `PAYMENT_PROVIDER` | `fake` ou `juntosefaz` |
| `GATEWAY_BASE_URL`, `GATEWAY_TOKEN`, `GATEWAY_TIMEOUT_MS` | Acesso ao gateway |
| `DEMO_MODE` | Contas e botões de avaliação; use `false` com dados reais |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | Administrador inicial |
| `NODE_ENV`, `PORT`, `LOG_LEVEL` | Execução; `production` exige HTTPS para o cookie de sessão |

## Limitações conhecidas

- O sandbox real não foi testado, como explicado acima.
- O gateway não documenta o envio de webhooks. O contrato do nosso endpoint é próprio e é exercitado por testes e por um script.
- Cobranças incertas exigem ação de um administrador.
- O limite de tentativas de login fica na memória e não é compartilhado entre instâncias.
- Estoque, frete, cartão, estorno, cancelamento pelo cliente e recuperação de senha estão fora desta versão.
- A demonstração na AWS usa uma única EC2 e é publicada por script, ainda sem deploy automático pelo GitHub Actions.

## Uso de IA

A ferramenta usada foi o Claude Code, da Anthropic, em todas as etapas.

| Etapa | Uso da IA |
|---|---|
| Requisitos e planejamento | Leitura do desafio e da documentação do gateway, comparação de alternativas, tarefas e ADRs |
| Implementação | Escrita do código da API, da interface e das migrações |
| Testes | Escrita e execução dos testes de integração e E2E |
| Infraestrutura | Docker, CI, scripts da AWS e publicação da demonstração |
| Documentação | Redação do README, dos guias e da especificação OpenAPI |

O autor definiu o domínio da aplicação, o escopo do desafio, o uso da AWS, o domínio próprio e o acesso rápido para avaliação, e aprovou o plano antes da implementação.

**Validação do resultado:**

- lint, verificação de tipos e build;
- testes de integração com PostgreSQL real, incluindo concorrência, timeout e notificações inválidas;
- testes E2E no navegador, na aplicação local e na demonstração publicada;
- instalação a partir de um clone limpo, seguindo este README;
- verificação de HTTPS, portas expostas, logs e rollback na AWS;
- busca por segredos no histórico do Git.

O adaptador do gateway foi validado apenas contra um servidor que reproduz a documentação, como indicado nas limitações.
