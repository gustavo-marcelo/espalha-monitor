#!/bin/sh
set -eu

if [ -n "${JWT_SECRET_FILE:-}" ]; then
  JWT_SECRET="$(cat "$JWT_SECRET_FILE")"
  export JWT_SECRET
fi

if [ -n "${POSTGRES_PASSWORD_FILE:-}" ]; then
  POSTGRES_PASSWORD="$(cat "$POSTGRES_PASSWORD_FILE")"
  DATABASE_URL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@${POSTGRES_HOST:-postgres}:${POSTGRES_PORT:-5432}/${POSTGRES_DB}?schema=public"
  export DATABASE_URL
fi

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  PRISMA_BIN="/app/node_modules/.bin/prisma"

  if [ ! -x "$PRISMA_BIN" ]; then
    echo "prisma CLI não encontrado em $PRISMA_BIN" >&2
    exit 1
  fi

  "$PRISMA_BIN" migrate deploy --schema /app/backend/prisma/schema.prisma
fi

exec "$@"
