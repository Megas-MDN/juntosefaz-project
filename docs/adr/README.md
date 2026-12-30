# Registros de decisões de arquitetura

| ADR | Decisão |
|---|---|
| [0001](0001-monolito-modular.md) | Monólito modular em monorepo |
| [0002](0002-stack.md) | Express, React, PostgreSQL e Drizzle |
| [0003](0003-integracao-gateway.md) | Gateway isolado e confirmação pelo backend |
| [0004](0004-idempotencia.md) | Idempotência garantida pelo banco |
| [0005](0005-falhas-e-estados-incertos.md) | Estado explícito para resultados incertos |
| [0006](0006-webhook-assinado.md) | Webhook próprio com HMAC |
| [0007](0007-autenticacao.md) | Sessão em cookie e papéis |
| [0008](0008-deploy-aws.md) | EC2 e RDS |
| [0009](0009-processamento-assincrono.md) | Mensageria adiada |

"Aceita" indica que a decisão foi tomada, não que já foi implementada. Se uma decisão mudar, crie um novo ADR e marque o anterior como substituído.
