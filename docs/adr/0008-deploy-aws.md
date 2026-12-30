# ADR 0008: Deploy em EC2 e RDS

- **Status:** Aceita
- **Data:** 30/12/2026

## Contexto

A vaga cita EC2, RDS, S3 e CloudWatch. A conta usa o plano Free, com crédito limitado, e a URL pública é opcional no desafio.

## Decisão

Uma EC2 com Docker Compose e Caddy, RDS PostgreSQL privado, segredos no Parameter Store, imagens no ECR e logs no CloudWatch. A publicação usa scripts com a AWS CLI e o Systems Manager; a automação pelo GitHub Actions via OIDC fica para depois. Os detalhes estão no [plano de deploy](../deploy-aws.md).

## Alternativas

- **Vercel e Neon:** deploy mais simples, mas demonstra menos do que a vaga pede. É o plano B, e a aplicação Express não depende da AWS.
- **ECS Fargate com Load Balancer:** melhor disponibilidade, com mais custo e configuração.
- **Terraform:** melhor para equipes e mudanças frequentes, por guardar o estado e mostrar o plano. Com um único ambiente temporário, scripts repetíveis bastam.
- **PostgreSQL na EC2:** mais barato, mas perde o banco gerenciado.
- **Kubernetes:** complexidade sem justificativa nesta escala.

## Consequências

- O ambiente é próximo do local e fácil de explicar.
- Há um ponto único de falha, breve indisponibilidade no deploy e manutenção do sistema operacional.
- O S3 fica fora da primeira versão, pois as capas são URLs.
- A evolução natural é ECS com Load Balancer e RDS em múltiplas zonas, usando as mesmas imagens.
