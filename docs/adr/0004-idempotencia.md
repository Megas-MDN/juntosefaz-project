# ADR 0004: Idempotência garantida pelo banco

- **Status:** Aceita
- **Data:** 30/12/2026

## Contexto

Cliques duplos, retentativas e requisições simultâneas podem duplicar pedidos ou cobranças. Verificar antes de inserir não basta quando há concorrência. O gateway não documenta suporte a idempotência.

## Decisão

- **Pedido:** `Idempotency-Key` obrigatória, única por usuário, salva com o hash do conteúdo normalizado. Repetir devolve o mesmo pedido; mudar o conteúdo com a mesma chave responde 409.
- **Cobrança:** um índice único parcial permite só uma cobrança ativa por pedido (`creating`, `pending`, `unknown` ou `approved`). Uma segunda requisição recebe a existente.
- **Transição:** pedido e cobrança são bloqueados, sempre nessa ordem. Repetir o mesmo resultado não altera nada nem duplica o histórico.
- **Webhook:** `event_id` único, gravado na mesma transação do efeito.

## Alternativas

- **Desabilitar o botão:** melhora a experiência, mas não protege a API.
- **Bloqueio no Redis:** adiciona infraestrutura e ainda exigiria restrição no banco.

## Consequências

- A garantia vale mesmo com várias instâncias da API.
- A proteção cobre o nosso banco. Se o gateway criar uma cobrança e a resposta se perder, não há como descobrir isso nele; o [ADR 0005](0005-falhas-e-estados-incertos.md) trata desse caso.
- As chaves não expiram nesta versão.
