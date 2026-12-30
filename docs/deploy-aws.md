# Deploy na AWS

**Em produção:** <https://livraria.megas.uno>. DNS na Cloudflare, HTTPS emitido pelo Caddy.

A infraestrutura é criada por scripts com a AWS CLI, em [infra/aws](../infra/aws), na região `us-east-2`.

| Script | Função |
|---|---|
| `provision.sh` | Cria os recursos; pode ser repetido sem duplicar |
| `deploy.sh` | Publica o commit atual ou volta a uma versão anterior |
| `destroy.sh` | Exclui tudo, inclusive o banco, após confirmação |

## Recursos

| Recurso | Configuração | Motivo |
|---|---|---|
| EC2 `t3.small` | Amazon Linux 2023, Docker Compose, IP fixo, disco cifrado de 20 GB | Mesmas imagens do ambiente local |
| RDS `db.t4g.micro` | PostgreSQL 18, uma zona, sem acesso público, cifrado, backup de 1 dia | Banco gerenciado |
| ECR | Imagens imutáveis, marcadas com o SHA do commit | Publicação e rollback |
| Parameter Store | Segredos em `SecureString`, sob `/livraria/prod` | Segredos fora do repositório |
| CloudWatch | Logs por 7 dias e alarme de status da EC2 | Diagnóstico |

O custo estimado é de US$ 35 por mês, ou US$ 8 por semana, consumidos do crédito do plano Free. Parar a EC2 não basta para zerar o custo: discos e IP continuam cobrados, e o RDS religa após 7 dias. Use `destroy.sh`.

## Rede e acesso

- EC2: entrada só nas portas 80 e 443. A administração usa o Systems Manager, sem SSH.
- RDS: a porta 5432 aceita apenas o security group da EC2, com TLS e certificado validado.
- A role da EC2 lê apenas as imagens e os segredos do projeto e grava logs.
- Os contêineres não alcançam as credenciais da EC2, pois o serviço de metadados aceita um único salto.

## Primeira implantação

Requisitos: AWS CLI 2.32 ou mais recente, Docker e uma conta com MFA.

```bash
aws login --profile livraria --region us-east-2
infra/aws/provision.sh   # cerca de 10 minutos
infra/aws/deploy.sh      # exige Git sem alterações pendentes
```

O script gera os segredos e nunca os exibe. O endereço inicial é `<ip-com-hifens>.sslip.io`, e o Caddy obtém o certificado HTTPS.

## Domínio próprio

1. Crie um registro `A` apontando para o IP fixo. Na Cloudflare, use "DNS only", para o Caddy emitir o certificado.
2. Atualize o endereço e publique de novo:

```bash
aws ssm put-parameter --profile livraria --region us-east-2 --overwrite \
  --name /livraria/prod/SITE_ADDRESS --type String --value livraria.megas.uno
infra/aws/deploy.sh
```

Para redirecionar o endereço antigo, grave-o antes do deploy no parâmetro opcional `/livraria/prod/LEGACY_ADDRESS`.

## O que o deploy faz

1. Gera as imagens e envia ao ECR com o SHA do commit.
2. Pelo Systems Manager, a EC2 lê os segredos, baixa as imagens e aplica as migrações.
3. Sobe a nova versão e espera o health check.
4. Se o health check falhar, volta à versão anterior.

Há uma breve indisponibilidade na troca dos contêineres, aceitável para esta demonstração. A publicação automática pelo GitHub Actions, com OIDC, é a próxima evolução.

## Rollback

Execute `infra/aws/deploy.sh <sha>` com uma versão já publicada. O banco não é revertido automaticamente. Por isso, cada migração deve funcionar com a versão anterior do código: primeiro adicionar, depois migrar o uso e só então remover.

## Backup

O RDS mantém backup automático de 1 dia. Antes de um uso real, aumente a retenção e teste uma restauração.

## Riscos

- Uma única EC2 é um ponto único de falha.
- O `sslip.io`, usado só no endereço inicial e no redirecionamento, é um serviço de terceiros.
- Com `DEMO_MODE=true`, qualquer visitante pode agir como administrador.
- A conta fecha ao fim do plano Free ou dos créditos.

## Encerramento

Execute `infra/aws/destroy.sh` após o processo seletivo e confira o painel de cobrança.
