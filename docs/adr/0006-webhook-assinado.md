# ADR 0006: Webhook próprio com HMAC

- **Status:** Aceita
- **Data:** 30/12/2026

## Contexto

O desafio avalia a rejeição de notificações inválidas. O gateway tem um recurso `/webhooks`, mas não documenta eventos, assinatura nem política de envio.

## Decisão

Criar `POST /webhooks/payments` com contrato próprio, exercitado por testes e por um script.

- Corpo: `eventId`, `type`, `gatewayPaymentId`, `amountCents` e `occurredAt`.
- `X-Webhook-Timestamp`: horário do envio, com tolerância de 5 minutos.
- `X-Webhook-Signature`: HMAC-SHA256 de `timestamp.corpo-bruto`, comparado em tempo constante.

| Caso | Resposta |
|---|---|
| Assinatura inválida ou antiga | 401 |
| Corpo inválido | 400 |
| Cobrança desconhecida | 404 |
| Valor divergente ou transição proibida | 409, sem efeito |
| Evento novo e válido | 200 |
| Evento repetido | 200, sem efeito |

O webhook usa a mesma função de transição da simulação administrativa.

## Alternativas

- **Não ter webhook:** o desafio permite, mas a validação de notificações ficaria sem demonstração.
- **Inventar uma assinatura do gateway:** seria enganoso.

## Consequências

- O receptor fica pronto para um adaptador real.
- Este contrato **não é da Juntos Se Faz**. Se ela publicar um, a verificação e a tradução do corpo precisarão mudar.
