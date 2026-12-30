#!/usr/bin/env bash
# Exclui TODOS os recursos do projeto na AWS, inclusive o banco e seus dados. Não há como desfazer.
source "$(dirname "$0")/common.sh"
read -r -p "Excluir toda a infraestrutura e os dados de '$NAME'? Digite o nome para confirmar: " answer
[[ "$answer" == "$NAME" ]] || { echo "Cancelado"; exit 1; }

EC2=$(find_id aws ec2 describe-instances --filters "Name=tag:Name,Values=$NAME" Name=instance-state-name,Values=pending,running,stopping,stopped --query 'Reservations[0].Instances[0].InstanceId')
if [[ -n "$EC2" ]]; then
  aws ec2 terminate-instances --instance-ids "$EC2" >/dev/null
  aws ec2 wait instance-terminated --instance-ids "$EC2"
fi
ALLOC=$(find_id aws ec2 describe-addresses --filters "Name=tag:Project,Values=$NAME" --query 'Addresses[0].AllocationId')
[[ -z "$ALLOC" ]] || aws ec2 release-address --allocation-id "$ALLOC"

if aws rds describe-db-instances --db-instance-identifier "$NAME" >/dev/null 2>&1; then
  aws rds delete-db-instance --db-instance-identifier "$NAME" --skip-final-snapshot --delete-automated-backups >/dev/null
  aws rds wait db-instance-deleted --db-instance-identifier "$NAME"
fi
for group in "$NAME-db" "$NAME-web"; do
  id=$(find_id aws ec2 describe-security-groups --filters "Name=group-name,Values=$group" --query 'SecurityGroups[0].GroupId')
  [[ -z "$id" ]] || aws ec2 delete-security-group --group-id "$id" >/dev/null
done

for repo in api web; do aws ecr delete-repository --repository-name "$NAME-$repo" --force >/dev/null 2>&1 || true; done
aws cloudwatch delete-alarms --alarm-names "$NAME-ec2-status"
aws logs delete-log-group --log-group-name "$PREFIX" 2>/dev/null || true
for param in $(aws ssm get-parameters-by-path --path "$PREFIX" --query 'Parameters[].Name' --output text); do
  aws ssm delete-parameter --name "$param"
done
if aws iam get-role --role-name "$NAME-ec2" >/dev/null 2>&1; then
  aws iam remove-role-from-instance-profile --instance-profile-name "$NAME-ec2" --role-name "$NAME-ec2" 2>/dev/null || true
  aws iam delete-instance-profile --instance-profile-name "$NAME-ec2" 2>/dev/null || true
  aws iam delete-role-policy --role-name "$NAME-ec2" --policy-name app
  aws iam detach-role-policy --role-name "$NAME-ec2" --policy-arn arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore
  aws iam delete-role --role-name "$NAME-ec2"
fi
echo "Tudo removido. Confira o painel de cobrança nos próximos dias."
