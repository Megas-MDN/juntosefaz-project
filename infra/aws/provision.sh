#!/usr/bin/env bash
# Cria a infraestrutura. Pode ser repetido: recursos existentes são reaproveitados.
source "$(dirname "$0")/common.sh"
ACCOUNT=$(account)

echo "== Registros de imagem e logs"
for repo in api web; do
  aws ecr describe-repositories --repository-names "$NAME-$repo" >/dev/null 2>&1 ||
    aws ecr create-repository --repository-name "$NAME-$repo" --image-tag-mutability IMMUTABLE --tags "$TAGS" >/dev/null
done
aws logs create-log-group --log-group-name "$PREFIX" --tags "Project=$NAME" 2>/dev/null || true
aws logs put-retention-policy --log-group-name "$PREFIX" --retention-in-days 7

echo "== Rede"
VPC=$(find_id aws ec2 describe-vpcs --filters Name=is-default,Values=true --query 'Vpcs[0].VpcId')
[[ -n "$VPC" ]] || { echo "VPC padrão não encontrada"; exit 1; }
security_group() {
  local id
  id=$(find_id aws ec2 describe-security-groups --filters "Name=vpc-id,Values=$VPC" "Name=group-name,Values=$1" --query 'SecurityGroups[0].GroupId')
  [[ -n "$id" ]] || id=$(aws ec2 create-security-group --vpc-id "$VPC" --group-name "$1" --description "$2" \
    --tag-specifications "ResourceType=security-group,Tags=[{$TAGS}]" --query GroupId --output text)
  echo "$id"
}
allow() { # falha só se o erro não for "regra já existe"
  local out
  out=$(aws ec2 authorize-security-group-ingress "$@" 2>&1) || grep -q Duplicate <<<"$out" || { echo "$out" >&2; return 1; }
}
WEB_SG=$(security_group "$NAME-web" "HTTP e HTTPS publicos")
DB_SG=$(security_group "$NAME-db" "PostgreSQL somente a partir da aplicacao")
allow --group-id "$WEB_SG" --protocol tcp --port 80 --cidr 0.0.0.0/0
allow --group-id "$WEB_SG" --protocol tcp --port 443 --cidr 0.0.0.0/0
allow --group-id "$DB_SG" --protocol tcp --port 5432 --source-group "$WEB_SG"

echo "== Permissões da EC2"
aws iam get-role --role-name "$NAME-ec2" >/dev/null 2>&1 || aws iam create-role --role-name "$NAME-ec2" --tags "$TAGS" \
  --assume-role-policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"ec2.amazonaws.com"},"Action":"sts:AssumeRole"}]}' >/dev/null
aws iam attach-role-policy --role-name "$NAME-ec2" --policy-arn arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore
aws iam put-role-policy --role-name "$NAME-ec2" --policy-name app --policy-document "{
  \"Version\": \"2012-10-17\",
  \"Statement\": [
    {\"Effect\": \"Allow\", \"Action\": \"ecr:GetAuthorizationToken\", \"Resource\": \"*\"},
    {\"Effect\": \"Allow\", \"Action\": [\"ecr:BatchGetImage\", \"ecr:GetDownloadUrlForLayer\", \"ecr:BatchCheckLayerAvailability\"],
     \"Resource\": \"arn:aws:ecr:$AWS_REGION:$ACCOUNT:repository/$NAME-*\"},
    {\"Effect\": \"Allow\", \"Action\": \"ssm:GetParametersByPath\", \"Resource\": \"arn:aws:ssm:$AWS_REGION:$ACCOUNT:parameter$PREFIX\"},
    {\"Effect\": \"Allow\", \"Action\": [\"logs:CreateLogStream\", \"logs:PutLogEvents\"],
     \"Resource\": \"arn:aws:logs:$AWS_REGION:$ACCOUNT:log-group:$PREFIX:*\"}
  ]}"
if ! aws iam get-instance-profile --instance-profile-name "$NAME-ec2" >/dev/null 2>&1; then
  aws iam create-instance-profile --instance-profile-name "$NAME-ec2" --tags "$TAGS" >/dev/null
  aws iam add-role-to-instance-profile --instance-profile-name "$NAME-ec2" --role-name "$NAME-ec2"
  aws iam wait instance-profile-exists --instance-profile-name "$NAME-ec2"
  sleep 10 # propagação do IAM
fi

echo "== Segredos"
umask 077
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
# Valores passam por arquivo temporário, para não aparecerem na lista de processos.
put_param() { # nome tipo valor
  printf '{"Name":"%s/%s","Type":"%s","Value":"%s"}' "$PREFIX" "$1" "$2" "$3" >"$WORK/param.json"
  aws ssm put-parameter --overwrite --cli-input-json "file://$WORK/param.json" >/dev/null
}
has_param() { aws ssm get-parameter --name "$PREFIX/$1" >/dev/null 2>&1; }
for secret in JWT_SECRET WEBHOOK_SECRET SEED_ADMIN_PASSWORD; do
  has_param "$secret" || put_param "$secret" SecureString "$(openssl rand -hex 32)"
done

echo "== Banco de dados"
if ! aws rds describe-db-instances --db-instance-identifier "$NAME" >/dev/null 2>&1; then
  has_param DB_PASSWORD || put_param DB_PASSWORD SecureString "$(openssl rand -hex 24)"
  DB_PASSWORD=$(aws ssm get-parameter --name "$PREFIX/DB_PASSWORD" --with-decryption --query Parameter.Value --output text)
  cat >"$WORK/rds.json" <<JSON
{"DBInstanceIdentifier": "$NAME", "DBName": "$NAME", "Engine": "postgres", "EngineVersion": "${PG_VERSION:-18}",
 "DBInstanceClass": "db.t4g.micro", "AllocatedStorage": 20, "StorageType": "gp3", "StorageEncrypted": true,
 "MasterUsername": "$NAME", "MasterUserPassword": "$DB_PASSWORD", "VpcSecurityGroupIds": ["$DB_SG"],
 "PubliclyAccessible": false, "MultiAZ": false, "BackupRetentionPeriod": 1, "AutoMinorVersionUpgrade": true,
 "Tags": [{"Key": "Project", "Value": "$NAME"}]}
JSON
  unset DB_PASSWORD
  aws rds create-db-instance --cli-input-json "file://$WORK/rds.json" >/dev/null
fi

echo "== Servidor"
EC2=$(find_id aws ec2 describe-instances --filters "Name=tag:Name,Values=$NAME" Name=instance-state-name,Values=pending,running,stopped --query 'Reservations[0].Instances[0].InstanceId')
if [[ -z "$EC2" ]]; then
  EC2=$(aws ec2 run-instances --instance-type t3.small \
    --image-id resolve:ssm:/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64 \
    --iam-instance-profile "Name=$NAME-ec2" --security-group-ids "$WEB_SG" \
    --metadata-options HttpTokens=required,HttpPutResponseHopLimit=1 \
    --block-device-mappings 'DeviceName=/dev/xvda,Ebs={VolumeSize=20,VolumeType=gp3,Encrypted=true}' \
    --credit-specification CpuCredits=standard \
    --user-data "file://$(dirname "$0")/user-data.sh" \
    --tag-specifications "ResourceType=instance,Tags=[{Key=Name,Value=$NAME},{$TAGS}]" "ResourceType=volume,Tags=[{$TAGS}]" \
    --query 'Instances[0].InstanceId' --output text)
fi
aws ec2 wait instance-running --instance-ids "$EC2"
ALLOC=$(find_id aws ec2 describe-addresses --filters "Name=tag:Project,Values=$NAME" --query 'Addresses[0].AllocationId')
[[ -n "$ALLOC" ]] || ALLOC=$(aws ec2 allocate-address --tag-specifications "ResourceType=elastic-ip,Tags=[{$TAGS}]" --query AllocationId --output text)
aws ec2 associate-address --instance-id "$EC2" --allocation-id "$ALLOC" >/dev/null
IP=$(aws ec2 describe-addresses --allocation-ids "$ALLOC" --query 'Addresses[0].PublicIp' --output text)

echo "== Alarme"
aws cloudwatch put-metric-alarm --alarm-name "$NAME-ec2-status" --namespace AWS/EC2 --metric-name StatusCheckFailed \
  --dimensions "Name=InstanceId,Value=$EC2" --statistic Maximum --period 60 --evaluation-periods 3 \
  --threshold 1 --comparison-operator GreaterThanOrEqualToThreshold --tags "$TAGS"

echo "== Configuração"
has_param SITE_ADDRESS || put_param SITE_ADDRESS String "${IP//./-}.sslip.io"
has_param DEMO_MODE || put_param DEMO_MODE String true
has_param PAYMENT_PROVIDER || put_param PAYMENT_PROVIDER String fake
has_param SEED_ADMIN_EMAIL || put_param SEED_ADMIN_EMAIL String admin@estante.test

echo "Aguardando o banco (cerca de 10 minutos na primeira vez)"
aws rds wait db-instance-available --db-instance-identifier "$NAME"
echo "Pronto: IP $IP"
