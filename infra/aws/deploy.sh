#!/usr/bin/env bash
# Publica o commit atual: deploy.sh. Volta a uma versão já publicada: deploy.sh <tag>
source "$(dirname "$0")/common.sh"
cd "$(dirname "$0")/../.."
REGISTRY="$(account).dkr.ecr.$AWS_REGION.amazonaws.com"
TAG=${1:-$(git rev-parse --short=12 HEAD)}

if [[ $# -eq 0 ]]; then
  [[ -z $(git status --porcelain) ]] || { echo "Há alterações sem commit"; exit 1; }
  # Credencial do registro em diretório temporário, sem alterar o login do Docker do usuário.
  BUILDER_CONFIG=${DOCKER_CONFIG:-$HOME/.docker}
  AUTH=$(mktemp -d); trap 'rm -rf "$AUTH"' EXIT
  [[ -d $BUILDER_CONFIG/cli-plugins ]] && ln -s "$BUILDER_CONFIG/cli-plugins" "$AUTH/cli-plugins"
  aws ecr get-login-password | docker --config "$AUTH" login --username AWS --password-stdin "$REGISTRY" >/dev/null 2>&1
  for app in api web; do
    if aws ecr describe-images --repository-name "$NAME-$app" --image-ids "imageTag=$TAG" >/dev/null 2>&1; then continue; fi
    docker build -q --platform linux/amd64 -f "apps/$app/Dockerfile" -t "$REGISTRY/$NAME-$app:$TAG" . >/dev/null
    docker --config "$AUTH" push -q "$REGISTRY/$NAME-$app:$TAG"
  done
fi

EC2=$(aws ec2 describe-instances --filters "Name=tag:Name,Values=$NAME" Name=instance-state-name,Values=running --query 'Reservations[0].Instances[0].InstanceId' --output text)
DB_HOST=$(aws rds describe-db-instances --db-instance-identifier "$NAME" --query 'DBInstances[0].Endpoint.Address' --output text)
b64() { base64 -w0 "$1"; }
PARAMS=$(cat <<JSON
{"commands": [
  "set -e",
  "echo $(b64 infra/docker-compose.prod.yml) | base64 -d > /opt/livraria/docker-compose.yml",
  "echo $(b64 infra/aws/remote-deploy.sh) | base64 -d > /opt/livraria/remote-deploy.sh",
  "AWS_REGION=$AWS_REGION REGISTRY=$REGISTRY DB_HOST=$DB_HOST bash /opt/livraria/remote-deploy.sh $TAG"
], "executionTimeout": ["600"]}
JSON
)
ID=$(aws ssm send-command --instance-ids "$EC2" --document-name AWS-RunShellScript --comment "deploy $TAG" --parameters "$PARAMS" --query Command.CommandId --output text)
while :; do
  sleep 4
  STATUS=$(aws ssm get-command-invocation --command-id "$ID" --instance-id "$EC2" --query Status --output text 2>/dev/null || echo Pending)
  [[ "$STATUS" =~ ^(Pending|InProgress|Delayed)$ ]] || break
done
aws ssm get-command-invocation --command-id "$ID" --instance-id "$EC2" --query '[StandardOutputContent,StandardErrorContent]' --output text | tail -40
echo "Resultado: $STATUS"
[[ "$STATUS" == Success ]]
