#!/bin/sh
set -u

if [ "${1:-}" != "--confirmed" ]; then
  echo "uso: $0 --confirmed" >&2
  exit 2
fi

export LC_ALL=C
export DEBIAN_FRONTEND=noninteractive

logger -t lsm-apt-upgrade "iniciando upgrade confirmado"

apt-get -y --no-install-recommends upgrade
status=$?

logger -t lsm-apt-upgrade "upgrade finalizado com código $status"

exit "$status"
