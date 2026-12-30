# ADR 0007: Sessão em cookie e papéis

- **Status:** Aceita
- **Data:** 30/12/2026

## Contexto

Clientes só podem ver os próprios pedidos, e operações administrativas precisam de proteção. Front e API ficam no mesmo domínio.

## Decisão

- Senhas com Argon2id.
- JWT de 2 horas em cookie `httpOnly`, `SameSite=Lax` e `Secure` em produção.
- Usuário e papel lidos do banco a cada requisição autenticada.
- Papéis `customer` e `admin`. O cadastro público cria apenas `customer`; o administrador vem do seed.
- Pedido de outro usuário responde 404, para não revelar que existe.
- Escritas com cookie conferem o cabeçalho `Origin`; o login tem limite de tentativas.
- Contas de avaliação com senha pública existem só com `DEMO_MODE=true`. O padrão é desligado, e desligar bloqueia o login delas mesmo que já estejam no banco.

## Alternativas

- **Token no `localStorage`:** ficaria exposto a scripts em caso de XSS.
- **Sessão no banco:** permite revogação imediata, ao custo de mais uma tabela e limpeza.
- **Cognito ou similar:** dependência externa excessiva para este escopo.

## Consequências

- Em modo de demonstração, qualquer visitante pode agir como administrador. Por isso, ele não deve ser usado com dados reais.
- Mudanças de papel valem imediatamente.
- O logout apaga o cookie, mas um token copiado continua válido até expirar.
- O limite de tentativas fica em memória e precisará de armazenamento compartilhado com mais de uma instância.
- Recuperação de senha, verificação de e-mail e MFA ficam para depois.
