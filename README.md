# Livraria: pedidos e pagamentos

Aplicação web para comprar livros com checkout Pix em ambiente de testes, feita para o desafio técnico de Full Stack Sênior.

> **Estado atual:** planejamento concluído, implementação ainda não iniciada. Os documentos descrevem o projeto pretendido. O andamento real está em [docs/TASKS.md](docs/TASKS.md).

## Documentação

| Documento | Conteúdo |
|---|---|
| [Arquitetura](docs/arquitetura.md) | Componentes, modelo de dados, estados, API e fluxos |
| [Tarefas](docs/TASKS.md) | Etapas, critérios de aceite e ordem de corte |
| [Passo a passo](docs/passo-a-passo.md) | Do ambiente local à entrega |
| [Deploy na AWS](docs/deploy-aws.md) | Recursos, segredos, publicação e rollback |
| [ADRs](docs/adr/README.md) | Decisões técnicas e trade-offs |

## Stack

React, Vite, Node.js, Express, TypeScript, PostgreSQL, Drizzle, Zod, Vitest, Playwright, Docker Compose, GitHub Actions e AWS.

## Limitações conhecidas

- O gateway é simulado e não guarda dados: nenhum pagamento é real.
- O gateway não documenta o envio de webhooks. O contrato do nosso endpoint é próprio e é exercitado por um script.
- Estoque, frete, cartão, estorno e cancelamento pelo cliente estão fora da primeira versão.

## Uso de IA

O Claude Code foi usado no levantamento de requisitos, no planejamento e na redação destes documentos. Esta seção será completada na entrega com as etapas de implementação e a forma de revisão e validação.
