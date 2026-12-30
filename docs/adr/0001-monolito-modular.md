# ADR 0001: Monólito modular em monorepo

- **Status:** Aceita
- **Data:** 30/12/2026

## Contexto

O domínio é pequeno, o prazo é curto e pedido e pagamento precisam mudar juntos de forma consistente.

## Decisão

Uma única API Express, dividida em módulos (`auth`, `books`, `orders`, `payments`, `webhooks`), e um front React no mesmo repositório. Um módulo usa outro pelo serviço, sem acessar suas tabelas diretamente. A exceção é a transição de pagamento, que atualiza cobrança e pedido em uma única transação.

## Alternativas

- **Microsserviços:** exigiriam transações distribuídas e mais operação, sem benefício nesta escala.
- **Next.js full stack:** menos peças, mas esconderia a API Express pedida na vaga.

## Consequências

- Consistência com transações locais, um deploy e testes mais simples.
- Os módulos escalam juntos, e os limites entre eles dependem de disciplina e revisão.
- `payments` é o primeiro candidato a virar serviço, se volume ou equipe justificarem.
