#!/bin/bash
set -euxo pipefail
dnf install -y docker
systemctl enable --now docker
# Plugin do Compose com versão fixa e soma de verificação publicada na mesma release.
V=v5.6.0
D=/usr/local/lib/docker/cli-plugins
F=docker-compose-linux-x86_64
mkdir -p "$D" /opt/livraria
cd "$(mktemp -d)"
curl -fsSLO "https://github.com/docker/compose/releases/download/$V/$F"
curl -fsSLO "https://github.com/docker/compose/releases/download/$V/$F.sha256"
sha256sum -c "$F.sha256"
install -m 755 "$F" "$D/docker-compose"
curl -fsSL -o /opt/livraria/rds.pem https://truststore.pki.rds.amazonaws.com/us-east-2/us-east-2-bundle.pem
chmod 644 /opt/livraria/rds.pem
touch /opt/livraria/ready
