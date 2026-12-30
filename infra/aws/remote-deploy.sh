#!/bin/bash
# Executado na EC2 pelo Systems Manager: remote-deploy.sh <tag>
set -euo pipefail
TAG=$1
cd /opt/livraria
[[ -f ready ]] || { echo "servidor ainda inicializando"; exit 1; }
umask 077

aws ssm get-parameters-by-path --path /livraria/prod --with-decryption --region "$AWS_REGION" \
  --query 'Parameters[].[Name,Value]' --output text >params
get() { awk -F'\t' -v n="/livraria/prod/$1" '$1 == n { print $2 }' params; }
SITE_ADDRESS=$(get SITE_ADDRESS)
LEGACY_ADDRESS=$(get LEGACY_ADDRESS)
{
  echo NODE_ENV=production
  echo PORT=3000
  echo "APP_ORIGIN=https://$SITE_ADDRESS"
  echo "DATABASE_URL=postgres://livraria:$(get DB_PASSWORD)@$DB_HOST:5432/livraria?sslmode=verify-full"
  for k in JWT_SECRET WEBHOOK_SECRET SEED_ADMIN_EMAIL SEED_ADMIN_PASSWORD DEMO_MODE PAYMENT_PROVIDER GATEWAY_TOKEN; do
    v=$(get "$k"); [[ -z "$v" ]] || echo "$k=$v"
  done
} >.env
rm params
export AWS_REGION REGISTRY SITE_ADDRESS LEGACY_ADDRESS TAG

aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "$REGISTRY" >/dev/null 2>&1
start() { docker compose --progress quiet up -d --wait --wait-timeout 90 api web; }
docker compose --progress quiet pull api web migrate
docker compose --progress quiet run --rm migrate
PREVIOUS=$(cat current-tag 2>/dev/null || true)
if start; then
  echo "$TAG" >current-tag
  docker image prune -af --filter until=168h >/dev/null
  echo "versão $TAG no ar"
else
  echo "versão $TAG falhou no health check"
  if [[ -n "$PREVIOUS" ]]; then TAG=$PREVIOUS start && echo "rollback para $PREVIOUS concluído"; fi
  exit 1
fi
