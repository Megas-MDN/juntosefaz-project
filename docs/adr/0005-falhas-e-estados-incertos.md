# ADR 0005: Estado explícito para resultados incertos

- **Status:** Aceita
- **Data:** 30/12/2026

## Contexto

Após um timeout na criação, não sabemos se o gateway processou a chamada. Tratar como falha e tentar de novo poderia duplicar a cobrança.

## Decisão

A cobrança é gravada como `creating` antes da chamada, que tem limite de 8 segundos.

| Situação | Resultado |
|---|---|
| Resposta válida | `pending` |
| Rejeição clara, como 401, 422 ou 429 | `failed`, com código do erro |
| Timeout, queda de conexão, erro 5xx ou resposta inválida | `unknown` |
| Processo encerrado durante a chamada | Permanece `creating`; após 1 minuto, pode ser resolvida como `unknown` |
| Falha ao aprovar ou recusar | Permanece `pending`; pode repetir com o mesmo ID |

Não há retentativa automática na criação. Um administrador encerra a cobrança incerta como `failed`, com motivo registrado, e o cliente pode tentar novamente.

## Alternativas

- **Repetir automaticamente:** arriscado sem idempotência documentada no provedor.
- **Consultar pela referência:** o gateway não persiste dados, então a resposta não provaria nada.
- **Circuit breaker:** útil com volume maior; desnecessário agora.

## Consequências

- A incerteza fica visível e auditável, em vez de parecer sucesso ou falha.
- Exige ação manual. Isso é seguro aqui porque não há dinheiro real; em produção, seria preciso conciliar com o provedor antes de liberar outra cobrança.
