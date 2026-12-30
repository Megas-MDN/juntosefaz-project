# ADR 0002: Express, React, PostgreSQL e Drizzle

- **Status:** Aceita
- **Data:** 30/12/2026

## Contexto

A vaga pede Node.js, Express, TypeScript, PostgreSQL e Docker, e cita React como diferencial. As regras críticas dependem de transações, bloqueios e índices parciais.

## Decisão

- **API:** Express e TypeScript, com Zod na validação.
- **Banco:** PostgreSQL e Drizzle, com migrações SQL versionadas.
- **Front:** React, Vite e TanStack Query.
- **Testes:** Vitest, Supertest e Playwright.

## Alternativas

- **NestJS:** traz mais estrutura, porém mais código de base para um domínio pequeno.
- **Prisma:** ótima produtividade, mas bloqueios explícitos e índices parciais pedem mais SQL à parte.
- **SQL puro:** controle total, com mais mapeamento manual.
- **Firestore:** menos adequado às relações e restrições deste modelo.

## Consequências

- O SQL permanece visível e revisável, com tipos no código.
- O Express não impõe organização, então a separação entre rota, serviço e repositório precisa ser mantida por convenção.
