# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false

COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci

COPY frontend frontend
RUN npm run build -w frontend

FROM nginx:1.27-alpine

RUN apk add --no-cache gettext

COPY deploy/nginx/templates /etc/nginx/templates
COPY --from=build /app/frontend/dist /usr/share/nginx/html

EXPOSE 80 443
