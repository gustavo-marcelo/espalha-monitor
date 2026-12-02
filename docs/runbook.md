# Runbook — instalação, operação e recuperação

Este runbook cobre a implantação do LSM em produção dentro da VPN, com Docker Compose, Nginx/TLS e PostgreSQL.

## 1. Arquitetura de produção

```text
VPN
 │  HTTPS 443 (somente IP da VPN)
 ▼
nginx (TLS + SPA React + proxy /api/)
 │  rede interna do Compose
 ▼
api NestJS (porta 3000, sem publicação no host)
 │
 ▼
postgres 16 (sem publicação de porta)
```

- O Nginx é o único serviço com porta publicada.
- O PostgreSQL só existe na rede interna do Compose.
- A API roda como usuário `node`, com filesystem somente leitura e `/tmp` em tmpfs.
- As chaves SSH são montadas como volume somente leitura em `/app/secrets/ssh`.

## 2. Pré-requisitos

- Docker Engine 24+ e Docker Compose v2.
- IP fixo na VPN para o host do LSM.
- Registro DNS interno para o nome escolhido (ex.: `lsm.vpn.local`).
- Certificado TLS válido para esse nome (CA interna ou `mkcert`).
- Acesso SSH aos servidores gerenciados com o usuário `servermanager`.

## 3. Preparar segredos

Na raiz do repositório:

```bash
mkdir -p secrets secrets/ssh
openssl rand -hex 32 > secrets/postgres_password
openssl rand -hex 48 > secrets/jwt_secret
chmod 700 secrets secrets/ssh
chmod 600 secrets/postgres_password secrets/jwt_secret
```

Copie as chaves privadas usadas pelo LSM:

```bash
cp /caminho/prod-web-01 secrets/ssh/
chmod 600 secrets/ssh/*
```

Nunca versione `secrets/`. O `.gitignore` já ignora esse diretório.

## 4. Configurar ambiente

```bash
cp .env.production.example .env.production
# ajuste VPN_BIND_IP, SERVER_NAME e CORS_ORIGIN
```

Variáveis principais:

| Variável | Uso |
| --- | --- |
| `VPN_BIND_IP` | IP da interface VPN onde a porta 443 será publicada |
| `SERVER_NAME` | nome DNS interno do LSM |
| `CORS_ORIGIN` | origem permitida (mesmo domínio do Nginx) |
| `POSTGRES_DB` / `POSTGRES_USER` | banco e usuário internos |
| `RETENTION_DAYS` | retenção de snapshots, jobs e auditoria |
| `DISK_ALERT_PERCENT` | limite de alerta de uso de disco |

## 5. Certificado TLS

Com `mkcert` (ambiente de laboratório):

```bash
mkcert -install
mkcert -cert-file deploy/certs/fullchain.pem \
       -key-file deploy/certs/privkey.pem \
       lsm.vpn.local
```

Com CA interna, copie `fullchain.pem` e `privkey.pem` para `deploy/certs/` e garanta que o container consiga ler os arquivos.

O Compose publica **somente** `${VPN_BIND_IP}:443`. A porta 80 não é publicada; o redirecionamento HTTP existe apenas dentro do container.

## 6. Subir a stack

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs -f api
```

O entrypoint da API:

1. Lê `JWT_SECRET_FILE`.
2. Monta `DATABASE_URL` a partir do segredo do PostgreSQL.
3. Executa `prisma migrate deploy` (controlado por `RUN_MIGRATIONS`).
4. Inicia o NestJS.

Healthchecks:

```bash
curl -k https://lsm.vpn.local/api/v1/health/ready
```

Resposta esperada:

```json
{ "status": "ok", "database": "up" }
```

## 7. Criar o primeiro administrador

Com a API no ar:

```bash
docker compose -f docker-compose.prod.yml exec api \
  sh -c 'SEED_ADMIN_EMAIL=admin@lsm.local SEED_ADMIN_PASSWORD="TROQUE_ESTA_SENHA" npm run db:seed:prod'
```

Ou crie o usuário pela API após um seed inicial e troque a senha imediatamente.

## 8. Firewall (VPN-only)

Script de referência:

```bash
cd deploy/scripts
VPN_CIDR=10.8.0.0/24 ./firewall-vpn.sh --confirmed
```

Regras aplicadas:

- nega entrada por padrão;
- libera SSH e HTTPS apenas para `VPN_CIDR`;
- não libera 80/443 para a internet;
- o PostgreSQL não tem porta publicada no host.

> Execute em janela de manutenção e confirme o CIDR da VPN antes. Um CIDR errado pode bloquear o acesso.

## 9. Backup

```bash
cd deploy/scripts
./backup-postgres.sh
```

O script usa `pg_dump -Fc` via `docker compose exec` e grava em `./backups/lsm-<timestamp>.dump`, removendo backups mais antigos que `BACKUP_RETENTION_DAYS` (padrão 14).

Agende no host, por exemplo:

```cron
15 2 * * * cd /opt/lsm && ./deploy/scripts/backup-postgres.sh >> /var/log/lsm-backup.log 2>&1
```

## 10. Restore

Em caso de perda ou corrupção:

```bash
docker compose -f docker-compose.prod.yml stop api
cd deploy/scripts
./restore-postgres.sh --confirmed ../backups/lsm-20260101T020000Z.dump
docker compose -f docker-compose.prod.yml start api
```

O script usa `pg_restore --clean --if-exists`. Valide sempre em um banco limpo antes de restaurar em produção.

### Teste de restore em ambiente limpo

1. Suba um PostgreSQL temporário.
2. Restaure o dump.
3. Rode as migrations (`prisma migrate deploy`) e confira `app_user`, `managed_server`, `job`.
4. Faça login e valide `/health/ready` e `/dashboard`.

## 11. Atualização da aplicação

```bash
git pull
docker compose -f docker-compose.prod.yml --env-file .env.production build api nginx
docker compose -f docker-compose.prod.yml --env-file .env.production up -d
docker compose -f docker-compose.prod.yml logs -f api
```

As migrations rodam automaticamente no entrypoint. Para desativar, use `RUN_MIGRATIONS=false` e execute manualmente.

## 12. Rotação de segredos

### JWT

1. Gere novo segredo em `secrets/jwt_secret`.
2. Reinicie a API.
3. Todas as sessões existentes serão invalidadas.

### Senha do PostgreSQL

1. Gere novo valor em `secrets/postgres_password`.
2. Altere a senha no banco com `ALTER USER`.
3. Reinicie a API.

### Chaves SSH

Siga o `docs/manual-identidade-ssh.md` (seção de rotação). Atualize o arquivo em `secrets/ssh` ou edite a identidade no LSM.

## 13. Recuperação de desastres

| Cenário | Ação |
| --- | --- |
| API não sobe | `docker compose logs api`; verifique `DATABASE_URL`, segredos e migrations |
| PostgreSQL indisponível | `docker compose ps postgres`; veja o healthcheck e os logs |
| Job preso em `RUNNING` | reinicie a API; jobs `RUNNING` não são reivindicados novamente; avalie manualmente e crie novo job |
| Fingerprint mudou | confirme por console e edite a identidade SSH |
| Disco cheio no host | aumente o volume, limpe `backups/` antigos e rode a retenção |
| Perda do banco | restaure o último dump e valide login/dashboard |
| Certificado expirado | substitua `deploy/certs` e recarregue o Nginx |

## 14. Operação diária

- Verifique `/dashboard` para servidores offline, atualizações de segurança e discos acima do limite.
- Aprove jobs críticos em **Jobs** (fluxo OPERATOR → ADMIN).
- Revise **Auditoria** periodicamente.
- Confirme que os backups estão sendo gerados.
- Acompanhe logs com `requestId` no stdout do container da API.

## 15. Teste de carga leve

Com a stack de desenvolvimento ou produção:

```bash
BASE_URL=https://lsm.vpn.local/api/v1 \
EMAIL=admin@lsm.local PASSWORD='...' \
CONCURRENCY=20 REQUESTS=200 \
node deploy/scripts/load-test.mjs
```

O script mede p50/p95/p99 e erros em endpoints de leitura. Para 20 servidores, acompanhe também a fila de jobs e o tempo de coleta.

## 16. Limitações conhecidas

- Nginx master roda como root para ler a chave TLS e publicar 443; workers rodam como `nginx`.
- O fluxo de aprovação aplica-se a `APT_UPGRADE` e `REBOOT`.
- A retenção roda uma vez por dia e apaga snapshots, jobs finalizados e auditoria além do período configurado.
- O teste de carga não simula SSH real; ele mede a camada HTTP.
