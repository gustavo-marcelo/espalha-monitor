#!/bin/sh
set -eu

if [ "${1:-}" != "--confirmed" ]; then
  echo "uso: $0 --confirmed /caminho/lsm-YYYYMMDDTHHMMSSZ.dump" >&2
  echo "pare a API antes de restaurar: docker compose -f docker-compose.prod.yml stop api" >&2
  exit 2
fi

file="${2:-}"

if [ -z "$file" ] || [ ! -f "$file" ]; then
  echo "arquivo de backup não encontrado: ${file:-<vazio>}" >&2
  exit 2
fi

COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
POSTGRES_USER="${POSTGRES_USER:-lsm}"
POSTGRES_DB="${POSTGRES_DB:-lsm}"

cd "$(dirname "$0")/../.."

docker compose -f "$COMPOSE_FILE" exec -T postgres \
  pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  --clean --if-exists --no-owner --no-privileges < "$file"

echo "restore concluído a partir de $file"
echo "suba a API novamente: docker compose -f $COMPOSE_FILE up -d api"
