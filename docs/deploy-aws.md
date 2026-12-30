# Deploy na AWS

> Plano de implantação. Nenhum recurso foi criado ainda.

## Recursos

Região `us-east-2`.

| Recurso | Configuração | Motivo |
|---|---|---|
| EC2 `t3.small` | Amazon Linux 2023, Docker, IP elástico | Reaproveita o Compose |
| RDS `db.t4g.micro` | PostgreSQL, uma zona, sem acesso público | Banco gerenciado |
| ECR | Imagens marcadas com o SHA do commit | Publicação e rollback |
| Parameter Store | Parâmetros `SecureString` padrão | Segredos fora do repositório |
| CloudWatch | Logs com retenção de 7 dias e alarme de status da EC2 | Diagnóstico |
| IAM | Uma role para a EC2 e outra para o GitHub via OIDC | Sem chaves permanentes |

O uso consome os créditos do plano Free. Não usar NAT Gateway nem Load Balancer, e confira os preços da região antes de criar os recursos.

## Rede e acesso

- EC2: entrada só nas portas 80 e 443. Administração pelo Session Manager, sem SSH.
- RDS: porta 5432 aceita apenas o security group da EC2, com TLS e certificado validado.
- Role da EC2: Session Manager, leitura do ECR, envio de logs e leitura de `/livraria/prod/*`.
- Role do GitHub: restrita a este repositório e à branch principal; envia imagens e aciona o deploy.

## Implantação inicial

1. Confirmar plano Free, MFA no root e alerta de orçamento.
2. Criar security groups, roles e repositórios ECR.
3. Criar o RDS e aguardar ficar disponível.
4. Cadastrar os segredos em `/livraria/prod/`: `DATABASE_URL`, `JWT_SECRET`, `WEBHOOK_SECRET`, `GATEWAY_TOKEN` e `SEED_ADMIN_PASSWORD`.
5. Criar a EC2, associar o IP elástico e instalar Docker e Compose.
6. Configurar o Caddy com `<ip-com-hifens>.sslip.io`.
7. Publicar as imagens, migrar, executar o seed e subir os contêineres.
8. Testar health check, login, compra e aprovação pela URL pública.

## Publicações seguintes

1. O CI executa lint, tipos, testes e build.
2. As imagens vão para o ECR com o SHA do commit.
3. O GitHub Actions aciona o script de deploy pelo Systems Manager.
4. A EC2 lê os segredos, executa as migrações e sobe a nova versão.
5. Se o health check falhar, o script volta ao SHA anterior.

Há uma breve indisponibilidade na troca dos contêineres, aceitável para esta demonstração.

## Rollback

A aplicação volta ao SHA anterior. O banco não é revertido automaticamente. Por isso, cada migração deve funcionar com a versão anterior do código: primeiro adicionar, depois migrar o uso e só então remover.

## Backup

Ativar os backups automáticos do RDS com a retenção permitida pelo plano e testar uma restauração antes de qualquer uso real.

## Riscos

- Uma única EC2 é um ponto único de falha.
- O `sslip.io` é um serviço de terceiros e a emissão do certificado pode esbarrar em limites. Um domínio próprio resolve.
- A conta fecha ao fim do plano Free ou dos créditos.

## Encerramento

Após o processo seletivo, remover EC2, volume, IP elástico, RDS, snapshots, imagens e logs.
