# Tarefas

**Prazo:** 31/12/2026, 23h59 (Brasília). Marque uma tarefa só depois de verificar o critério de aceite.

**Ordem de corte se faltar tempo:** T6 (AWS), depois T4.6 (refinamento visual) e T5.2 (E2E). As etapas 1 a 3 e a documentação não devem ser cortadas.

## T0. Preparação (responsável: candidato)
- [x] Conta AWS no plano Free
- [x] Conta no gateway
- [ ] T0.1 MFA no usuário root da AWS
- [ ] T0.2 Repositório GitHub vazio
- [ ] T0.3 Token do gateway no `.env` local (após T1.1)

## T1. Base
- [ ] **T1.1** Monorepo TypeScript com `web`, `api` e `shared`. *Aceite: lint, tipos e build passam.*
- [ ] **T1.2** Docker Compose com web, API e PostgreSQL. *Aceite: um comando sobe tudo e `/health` responde 200.*
- [ ] **T1.3** Schema e migrações com índices e restrições. *Aceite: rodam em banco vazio e são seguras se repetidas.*
- [ ] **T1.4** Seed de livros e administrador. *Aceite: repetir não duplica dados.*
- [ ] **T1.5** Configuração validada, erros centralizados e logs com correlação. *Aceite: a API não sobe sem variável obrigatória e segredos não aparecem nos logs.*

## T2. Autenticação, livros e pedidos
- [ ] **T2.1** Cadastro, login, logout e sessão. *Aceite: cookie `httpOnly`; excesso de tentativas dá 429.*
- [ ] **T2.2** Autorização por papel e por dono. *Aceite: cliente recebe 403 no admin e 404 em pedido alheio.*
- [ ] **T2.3** Catálogo paginado e cadastro de livros. *Aceite: dados inválidos dão 400 e livro inativo some do catálogo.*
- [ ] **T2.4** Criação de pedido com total no servidor. *Aceite: requisição com preço ou total é rejeitada.*
- [ ] **T2.5** Idempotência do pedido. *Aceite: requisições simultâneas com a mesma chave criam um pedido; conteúdo diferente dá 409.*
- [ ] **T2.6** Histórico e detalhe de pedidos. *Aceite: listagem paginada, com o histórico de status no detalhe.*

## T3. Pagamentos
- [ ] **T3.1** Interface `PaymentProvider`, versão falsa e adaptador do gateway. *Aceite: a mesma suíte de contrato cobre os dois, com HTTP simulado no adaptador.*
- [ ] **T3.2** Criação de cobrança. *Aceite: requisições simultâneas geram uma única cobrança ativa.*
- [ ] **T3.3** Timeout, erro e resposta inválida. *Aceite: resultado incerto vira `unknown`, sem retentativa automática.*
- [ ] **T3.4** Simulação e resolução pelo admin. *Aceite: só `approved` validado marca o pedido como pago.*
- [ ] **T3.5** Webhook assinado e script de envio. *Aceite: assinatura errada ou antiga dá 401; valor divergente é recusado; repetição não tem efeito.*
- [ ] **T3.6** Teste manual no sandbox. *Aceite: criar e aprovar funcionam com o token real; diferenças da documentação ficam registradas.*

## T4. Interface
- [ ] **T4.1** Base, rotas, cliente HTTP e sessão
- [ ] **T4.2** Catálogo e carrinho. *Aceite: o carrinho sobrevive a recarregar a página.*
- [ ] **T4.3** Checkout Pix. *Aceite: clique duplo não duplica; a tela avisa que o Pix é simulado.*
- [ ] **T4.4** Meus pedidos e detalhe. *Aceite: o status atualiza sem recarregar.*
- [ ] **T4.5** Admin de livros e pedidos
- [ ] **T4.6** Carregamento, vazio, erro, celular e teclado. *Aceite: compra completa em 375 px e só com teclado.*

## T5. Qualidade e documentação
- [ ] **T5.1** CI com instalação, lint, tipos, testes e build. *Aceite: execução verde no GitHub.*
- [ ] **T5.2** E2E da compra com o gateway falso
- [ ] **T5.3** OpenAPI. *Aceite: todas as rotas documentadas e acessíveis em `/api/docs`.*
- [ ] **T5.4** README final. *Aceite: clone limpo sobe seguindo só o README.*
- [ ] **T5.5** Revisão dos ADRs contra o código

## T6. AWS
- [ ] **T6.1** Rede, permissões, ECR e segredos
- [ ] **T6.2** RDS privado e EC2
- [ ] **T6.3** HTTPS, migrações e primeira publicação. *Aceite: compra completa na URL pública.*
- [ ] **T6.4** Deploy pelo GitHub Actions. *Aceite: sem chave AWS permanente no GitHub.*
- [ ] **T6.5** Logs, alarme e teste de rollback

## T7. Entrega (responsável: candidato)
- [ ] **T7.1** Conferir se há segredos no histórico do Git
- [ ] **T7.2** Revisar e saber explicar ADRs, pagamento e idempotência
- [ ] **T7.3** Completar a seção de uso de IA
- [ ] **T7.4** Enviar o e-mail com assunto `Entrega do desafio técnico Sênior — Nome completo`

## Cobertura do desafio

| Teste exigido | Tarefas |
|---|---|
| Pedido válido e valores manipulados | T2.4 |
| Pedidos ou cobranças duplicadas | T2.5, T3.2 |
| Confirmação válida e notificação inválida | T3.4, T3.5 |
| Timeout ou indisponibilidade | T3.3 |
| Acesso administrativo | T2.2 |
