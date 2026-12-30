# ADR 0009: Mensageria adiada

- **Status:** Aceita
- **Data:** 30/12/2026

## Contexto

Filas e Redis são diferenciais, mas o fluxo atual faz uma chamada externa por ação, com baixo volume.

## Decisão

Processar pagamentos de forma síncrona, sem Redis, RabbitMQ ou worker. O estado persistido antes da chamada permite migrar depois.

## Quando reconsiderar

| Sinal | Evolução |
|---|---|
| Gateway lento prende muitas requisições | Fila de criação de cobranças |
| Muitos casos `unknown` | Worker de conciliação, com provedor que permita consulta confiável |
| E-mail, nota fiscal ou envio após o pagamento | Tabela outbox gravada na transação e publicada por um worker |
| Pico de webhooks | Gravar o evento, responder e processar em seguida |

O primeiro passo seria uma outbox no PostgreSQL com um worker, e depois SQS se necessário. A entrega seria "pelo menos uma vez", então os consumidores continuariam idempotentes.

## Consequências

- Menos infraestrutura e falhas mais fáceis de entender agora.
- O cliente espera a resposta do gateway por até 8 segundos.
- Resultados incertos não se resolvem sozinhos.
