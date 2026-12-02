#!/bin/sh
set -u

if [ "${1:-}" != "--confirmed" ]; then
  echo "uso: $0 --confirmed" >&2
  exit 2
fi

logger -t lsm-reboot "reinicialização confirmada"

exec systemctl reboot
