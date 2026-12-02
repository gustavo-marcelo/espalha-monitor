#!/bin/sh
set -eu

COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
POSTGRES_USER="${POSTGRES_USER:-lsm}"
POSTGRES_DB="${POSTGRES_DB:-lsm}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"

cd "$(dirname "$0")/../.."
mkdir -p "$BACKUP_DIR"

file="$BACKUP_DIR/lsm-$(date -u +%Y%m%dT%H%M%SZ).dump"

docker compose -f "$COMPOSE_FILE" exec -T postgres \
  pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > "$file"

echo "backup criado: $file"
find "$BACKUP_DIR" -name 'lsm-*.dump' -mtime +"$RETENTION_DAYS" -delete
