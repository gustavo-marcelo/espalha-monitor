# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS deps
WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false

COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci

FROM deps AS build
COPY backend backend
RUN npx prisma generate --schema backend/prisma/schema.prisma
RUN npm run build -w backend

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/*

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/backend/dist ./backend/dist
COPY --from=build /app/backend/prisma ./backend/prisma
COPY --from=build /app/backend/src ./backend/src
COPY backend/package.json ./backend/package.json
COPY backend/docker-entrypoint.sh /usr/local/bin/lsm-entrypoint

RUN chmod +x /usr/local/bin/lsm-entrypoint \
  && mkdir -p /app/secrets/ssh \
  && chown -R node:node /app

USER node
WORKDIR /app/backend
EXPOSE 3000

ENTRYPOINT ["lsm-entrypoint"]
CMD ["node", "dist/main.js"]
