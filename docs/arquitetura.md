# Arquitetura

## Visão geral

```mermaid
flowchart LR
  N[Navegador] -->|HTTPS| C[Caddy]
  C --> W[React estático]
  C -->|/api| A[API Express]
  A --> P[(PostgreSQL)]
  A -->|Bearer token| G[Gateway Juntos Se Faz<br/>staging]
  S[Script de webhook] -->|HMAC| C
```

É um monólito modular em um monorepo ([ADR 0001](adr/0001-monolito-modular.md)).

```
apps/web          interface React
apps/api          Express: auth, books, orders, payments, webhooks
packages/shared   schemas Zod e tipos compartilhados
infra/            Caddyfile e Compose de produção
docs/             documentação e ADRs
```

Em cada módulo da API, a rota traduz HTTP, o serviço aplica as regras e o repositório acessa o banco. O serviço de pagamentos depende da interface `PaymentProvider`, nunca do gateway diretamente.

## Modelo de dados

```mermaid
erDiagram
  users ||--o{ orders : faz
  orders ||--|{ order_items : contem
  books ||--o{ order_items : referencia
  orders ||--o{ order_status_history : registra
  orders ||--o{ payments : tenta
  payments ||--o{ webhook_events : recebe
```

| Tabela | Campos principais | Restrições e índices |
|---|---|---|
| `users` | email, password_hash, role | email único; role `customer` ou `admin` |
| `books` | title, author, price_cents, cover_url, active | preço > 0; índice (`active`, `title`, `id`) |
| `orders` | user_id, status, total_cents, idempotency_key, request_hash | único (`user_id`, `idempotency_key`); índices (`user_id`, `created_at`, `id`) e (`status`, `created_at`) |
| `order_items` | order_id, book_id, title, unit_price_cents, quantity | quantidade > 0; único (`order_id`, `book_id`) |
| `order_status_history` | order_id, from_status, to_status, reason, actor, created_at | índice (`order_id`, `created_at`) |
| `payments` | order_id, provider_id, amount_cents, status, pix_code, error_code | `provider_id` único; índice único parcial de cobrança ativa por pedido |
| `webhook_events` | event_id, payment_id, type, received_at | `event_id` único |

Valores são inteiros em centavos. A conversão para decimal acontece só no adaptador do gateway. Título e preço são copiados para o item, para que mudanças no catálogo não alterem pedidos antigos.

As migrações são arquivos SQL versionados, executados por um comando separado antes de a API subir.

## Estados

```mermaid
stateDiagram-v2
  state Pedido {
    [*] --> pending_payment
    pending_payment --> paid
    pending_payment --> payment_failed
    payment_failed --> pending_payment: nova tentativa
    paid --> [*]
  }
```

```mermaid
stateDiagram-v2
  state Cobranca {
    [*] --> creating
    creating --> pending: resposta válida
    creating --> failed: rejeição do gateway
    creating --> unknown: timeout ou resposta inválida
    unknown --> failed: resolução do admin
    pending --> approved
    pending --> declined
  }
```

São ativas as cobranças `creating`, `pending`, `unknown` e `approved`. Toda mudança de cobrança passa por uma única função, que bloqueia o pedido e a cobrança, valida a transição e grava o histórico na mesma transação.

## API

Prefixo `/api/v1`. Listagens são paginadas.

| Acesso | Rota | Função |
|---|---|---|
| Público | `GET /health` | Saúde da API e do banco |
| Público | `/api/docs`, `/api/openapi.json` (sem o prefixo) | Documentação OpenAPI |
| Público | `GET /books`, `GET /books/:id` | Catálogo |
| Público | `POST /auth/register`, `POST /auth/login` | Conta e sessão |
| Público | `GET /auth/demo` | Contas de avaliação; lista vazia sem `DEMO_MODE` |
| Cliente | `POST /auth/logout`, `GET /auth/me` | Sessão |
| Cliente | `POST /orders` | Criar pedido; exige `Idempotency-Key` |
| Cliente | `GET /orders`, `GET /orders/:id` | Histórico e detalhe, só dos próprios |
| Cliente | `POST /orders/:id/payment` | Criar ou recuperar a cobrança ativa |
| Admin | `GET /admin/books`, `POST /admin/books`, `PATCH /admin/books/:id` | Livros, inclusive inativos |
| Admin | `GET /admin/orders`, `GET /admin/orders/:id` | Todos os pedidos |
| Admin | `POST /admin/payments/:id/simulate` | Simular `approve` ou `decline` |
| Admin | `POST /admin/payments/:id/resolve` | Encerrar cobrança incerta |
| Assinado | `POST /webhooks/payments` | Notificação com HMAC |

Formato único de erro:

```json
{ "error": { "code": "invalid_input", "message": "Quantidade inválida", "correlationId": "..." } }
```

## Fluxo de compra

```mermaid
sequenceDiagram
  actor U as Cliente
  actor D as Admin
  participant A as API
  participant B as PostgreSQL
  participant G as Gateway
  U->>A: POST /orders (livros, quantidades, chave)
  A->>B: calcula total e grava pedido + histórico
  U->>A: POST /orders/:id/payment
  A->>B: grava cobrança creating
  A->>G: POST /payments (timeout 8s)
  G-->>A: pending + pix_code
  A->>B: valida resposta e grava pending
  D->>A: POST /admin/payments/:id/simulate
  A->>G: POST /payments/:id/approve
  G-->>A: approved
  A->>B: cobrança approved + pedido paid + histórico
  U->>A: GET /orders/:id
  A-->>U: paid
```

Nenhuma transação do banco fica aberta durante uma chamada ao gateway.

## Observabilidade e segurança

- Logs JSON com ID de correlação, devolvido também no cabeçalho `X-Correlation-Id`.
- Tokens, cookies, senhas e código Pix são omitidos dos logs.
- Entradas validadas com Zod; campos desconhecidos são rejeitados.
- Helmet, limite de tentativas no login e verificação de `Origin` em operações de escrita com cookie.
