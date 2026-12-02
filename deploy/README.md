# Deploy

Artefatos de implantação do LSM.

## Arquivos

- `nginx/templates/default.conf.template`: TLS, SPA React, proxy `/api/` e headers de segurança.
- `nginx/Dockerfile`: build do frontend e imagem Nginx.
- `scripts/lsm-*.sh`: scripts remotos executados nos servidores gerenciados.
- `scripts/sudoers.example`: sudoers restrito (upgrade/reboot exigem `--confirmed`).
- `scripts/firewall-vpn.sh`: firewall VPN-only.
- `scripts/backup-postgres.sh` / `restore-postgres.sh`: backup e restore.
- `scripts/load-test.mjs`: teste de carga leve.
- `secrets.example/README.md`: como criar os segredos locais.
- `../docker-compose.prod.yml`: composição de produção.
- `../.env.production.example`: variáveis de produção.

## Subir produção

```bash
cp .env.production.example .env.production
mkdir -p secrets secrets/ssh
openssl rand -hex 32 > secrets/postgres_password
openssl rand -hex 48 > secrets/jwt_secret
chmod 600 secrets/postgres_password secrets/jwt_secret
# copie as chaves SSH para secrets/ssh e os certificados para deploy/certs

docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

- A porta 443 é publicada apenas em `VPN_BIND_IP`.
- O PostgreSQL não publica porta no host.
- A API roda como usuário `node`, com filesystem somente leitura.
- As migrations rodam no entrypoint (`RUN_MIGRATIONS=true`).

## Operação

O passo a passo completo, incluindo TLS, firewall, backup, restore e recuperação, está em [`../docs/runbook.md`](../docs/runbook.md).

Checklist final: [`../docs/checklist-seguranca.md`](../docs/checklist-seguranca.md).
