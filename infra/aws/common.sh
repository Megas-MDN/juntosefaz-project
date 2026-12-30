# Carregado pelos demais scripts.
set -euo pipefail
export AWS_PROFILE="${AWS_PROFILE:-livraria}" AWS_REGION="${AWS_REGION:-us-east-2}" AWS_PAGER=""
NAME=livraria
PREFIX=/livraria/prod
TAGS="Key=Project,Value=$NAME"
account() { aws sts get-caller-identity --query Account --output text; }
# Consulta que devolve vazio quando o recurso não existe.
find_id() { local v; v=$("$@" --output text 2>/dev/null) || true; [[ "$v" == None ]] && v=""; echo "$v"; }
