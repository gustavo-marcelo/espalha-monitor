#!/bin/sh
set -eu

if [ "${1:-}" != "--confirmed" ]; then
  echo "uso: VPN_CIDR=10.8.0.0/24 $0 --confirmed" >&2
  echo "atenção: este script altera as regras do ufw." >&2
  exit 2
fi

VPN_CIDR="${VPN_CIDR:?defina VPN_CIDR, ex.: 10.8.0.0/24}"
SSH_PORT="${SSH_PORT:-22}"
HTTPS_PORT="${HTTPS_PORT:-443}"

ufw default deny incoming
ufw default allow outgoing
ufw allow from "$VPN_CIDR" to any port "$SSH_PORT" proto tcp
ufw allow from "$VPN_CIDR" to any port "$HTTPS_PORT" proto tcp
ufw --force enable
ufw status verbose

echo
echo "Portas 80 e 443 não são liberadas fora de $VPN_CIDR."
echo "O PostgreSQL não publica porta no host; ele só existe na rede interna do Compose."
