# ADR 0003: Gateway isolado e confirmação pelo backend

- **Status:** Aceita
- **Data:** 30/12/2026

## Contexto

O desafio pede Juntos Se Faz ou Pagsmile em ambiente de testes. A [documentação da Juntos Se Faz](https://www.juntosefaz.com.br/gateway/docs), consultada em 30/12/2026, indica que:

- as operações são simuladas e nada é persistido;
- `GET /payments/:id` aceita qualquer ID, e o exemplo sempre responde `pending`;
- `POST /payments/:id/approve` responde `approved` sem verificar o estado anterior;
- o exemplo de aprovação não inclui valor nem referência.

Logo, consultar a cobrança não serve como prova de pagamento.

## Decisão

Usar a Juntos Se Faz por trás da interface `PaymentProvider`.

1. O backend cria a cobrança e confere ID, valor, referência, status e ambiente.
2. Um administrador aciona a simulação, e o backend chama `approve` ou `decline`.
3. O pedido só muda se a resposta tiver o ID esperado, o status esperado e o ambiente `staging`.
4. O valor usado é o que foi gravado e conferido na criação.

A API pode consultar o gateway para diagnóstico, mas um `pending` consultado nunca desfaz um estado final local.

## Alternativas

- **Pagsmile:** não foi avaliada em profundidade. A Juntos Se Faz é a plataforma da própria vaga e já tínhamos conta.
- **Confirmar por consulta periódica:** não funcionaria, pois a consulta não reflete a aprovação.
- **Confirmar pelo navegador:** inseguro, porque o cliente poderia forjar o resultado.

## Consequências

- O fluxo passa pelo gateway sem confiar no navegador.
- A aprovação é uma simulação, não uma liquidação financeira, e isso fica explícito na interface.
- A liberação do token exigia um pagamento de R$ 8,90 em 30/12/2026. O adaptador foi escrito e testado contra um servidor local que reproduz a documentação, mas **ainda não foi exercitado no sandbox real**. O padrão é um provedor falso, identificado na interface.
- Um provedor real exigiria outro adaptador, consulta confiável e conciliação.
