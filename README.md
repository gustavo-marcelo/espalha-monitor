# Linux Server Manager (LSM)

Aplicação web centralizada para monitoramento e manutenção de servidores Ubuntu via SSH, sem agentes, com acesso exclusivo pela VPN.

## Stack

- **Frontend:** React + Vite + TypeScript, Tailwind CSS, shadcn/ui, TanStack Query
- **Backend:** NestJS + TypeScript
- **Banco:** PostgreSQL 16 com Prisma
- **SSH:** `ssh2`
- **Deploy:** Docker Compose + Nginx

## Estrutura

```text
.
├── backend/                 # API NestJS
├── frontend/                # SPA React
├── deploy/                  # arquivos de deploy (próximas fases)
├── docs/
│   ├── especificacao.md
│   ├── plano-de-desenvolvimento.md
│   └── manual-identidade-ssh.md
├── docker-compose.dev.yml   # PostgreSQL opcional em container
└── .env.example
```

## Pré-requisitos

- Node.js 22 ou superior
- npm 10 ou superior
- PostgreSQL 16 em `localhost:5432`
- Banco `lsm` criado
- Usuário de banco com permissão no schema `public`

O ambiente local já está configurado para:

```text
host: localhost
port: 5432
database: lsm
user: monitor
```

A senha e os demais segredos ficam em `.env`, que não é versionado.

## Configuração inicial

```bash
cp .env.example .env
# edite .env com a senha local
npm install
```

Criar o banco, caso ainda não exista:

```bash
createdb -h localhost -p 5432 -U monitor lsm
```

## Desenvolvimento

Em terminais separados:

```bash
npm run dev:backend
npm run dev:frontend
```

- Frontend: <http://localhost:5173>
- API: <http://localhost:3000/api/v1>
- Healthcheck: <http://localhost:3000/api/v1/health>

O Vite faz proxy de `/api` para `http://localhost:3000`, então o frontend usa caminhos relativos em desenvolvimento e produção.

## PostgreSQL opcional em container

O padrão do projeto é usar o PostgreSQL local. Para subir um banco isolado em container na porta `5433`:

```bash
docker compose -f docker-compose.dev.yml --profile container-db up -d
```

Nesse caso, ajuste `DATABASE_URL` no `.env` para a porta `5433`.

## Scripts

| Comando                              | Descrição                                |
| ------------------------------------ | ---------------------------------------- |
| `npm run dev:backend`                | API NestJS em modo watch                 |
| `npm run dev:frontend`               | Vite dev server                          |
| `npm run build`                      | Build de backend e frontend              |
| `npm run lint`                       | ESLint em todos os workspaces            |
| `npm run typecheck`                  | TypeScript em todos os workspaces        |
| `npm test`                           | Testes disponíveis                       |
| `npm run format`                     | Prettier em todo o repositório           |
| `npm run format:check`               | Verifica formatação sem alterar          |
| `npm run prisma:generate -w backend` | Gera o Prisma Client                     |
| `npm run prisma:migrate -w backend`  | Cria/aplica migration em desenvolvimento |
| `npm run prisma:deploy -w backend`   | Aplica migrations em produção            |
| `npm run db:seed -w backend`         | Cria o usuário administrador             |

## Banco de dados e seed

Depois de configurar o `.env`:

```bash
npm run prisma:generate -w backend
npm run prisma:migrate -w backend
npm run db:seed -w backend
```

O seed cria o administrador definido em `SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD`. Esses valores são apenas para desenvolvimento e devem ser trocados antes de qualquer deploy.

## Autenticação

A API usa JWT em cookie `HttpOnly`, `SameSite=Strict` e `Secure` em produção. O login retorna o usuário autenticado e define o cookie:

```bash
curl -c cookies.txt -H 'Content-Type: application/json' \
  -d '{"email":"admin@lsm.local","password":"SUA_SENHA"}' \
  http://localhost:3000/api/v1/auth/login

curl -b cookies.txt http://localhost:3000/api/v1/auth/me
```

Papéis:

| Papel      | Permissões                                                |
| ---------- | --------------------------------------------------------- |
| `ADMIN`    | Usuários, grupos, identidades SSH, servidores e auditoria |
| `OPERATOR` | Consulta e cadastro/edição de servidores, testes SSH      |
| `VIEWER`   | Somente leitura                                           |

Rotas administrativas retornam `403` para perfis sem permissão.

## SSH

1. Coloque a chave privada em `backend/secrets/ssh/` (diretório ignorado pelo Git).
2. Permissão recomendada: `chmod 600`.
3. Cadastre a identidade SSH com o fingerprint SHA256 do host.
4. Cadastre o servidor e execute `POST /servers/{id}/test-connection`.

O backend valida o fingerprint do host e rejeita a conexão quando ele não confere. Apenas comandos fixos da whitelist em `backend/src/ssh/ssh.commands.ts` são executados; nenhuma entrada do usuário é concatenada em comandos remotos.

Scripts remotos e exemplo de sudoers restrito estão em [`deploy/scripts`](deploy/scripts/README.md).

Passo a passo completo (criação do usuário no Ubuntu, geração da chave, fingerprint, cadastro, teste, rotação e troubleshooting): [`docs/manual-identidade-ssh.md`](docs/manual-identidade-ssh.md).

## Endpoints disponíveis

| Método           | Endpoint                                     | Papel mínimo                     |
| ---------------- | -------------------------------------------- | -------------------------------- |
| `POST`           | `/api/v1/auth/login`                         | público                          |
| `POST`           | `/api/v1/auth/logout`                        | autenticado                      |
| `GET`            | `/api/v1/auth/me`                            | autenticado                      |
| `GET`/`POST`     | `/api/v1/users`                              | `ADMIN`                          |
| `GET`/`POST`     | `/api/v1/server-groups`                      | `VIEWER` / `ADMIN`               |
| `PATCH`/`DELETE` | `/api/v1/server-groups/{id}`                 | `ADMIN`                          |
| `GET`/`POST`     | `/api/v1/ssh-identities`                     | `OPERATOR` / `ADMIN`             |
| `PATCH`/`DELETE` | `/api/v1/ssh-identities/{id}`                | `ADMIN`                          |
| `GET`            | `/api/v1/dashboard`                          | autenticado                      |
| `GET`/`POST`     | `/api/v1/servers`                            | `VIEWER` / `ADMIN` ou `OPERATOR` |
| `GET`/`PATCH`    | `/api/v1/servers/{id}`                       | `VIEWER` / `ADMIN` ou `OPERATOR` |
| `DELETE`         | `/api/v1/servers/{id}`                       | `ADMIN`                          |
| `POST`           | `/api/v1/servers/{id}/test-connection`       | `ADMIN` ou `OPERATOR`            |
| `POST`           | `/api/v1/servers/{id}/jobs/metrics-snapshot` | `ADMIN` ou `OPERATOR`            |
| `POST`           | `/api/v1/servers/{id}/jobs/disk-snapshot`    | `ADMIN` ou `OPERATOR`            |
| `POST`           | `/api/v1/servers/{id}/jobs/apt-refresh`      | `ADMIN` ou `OPERATOR`            |
| `POST`           | `/api/v1/servers/{id}/apt-refresh`           | `ADMIN` ou `OPERATOR`            |
| `GET`            | `/api/v1/servers/{id}/updates`               | autenticado                      |
| `POST`           | `/api/v1/servers/{id}/jobs/apt-upgrade`      | `ADMIN` ou `OPERATOR`            |
| `POST`           | `/api/v1/servers/{id}/jobs/reboot`           | `ADMIN`                          |
| `GET`            | `/api/v1/updates`                            | autenticado                      |
| `GET`/`POST`     | `/api/v1/jobs`                               | `VIEWER` / `ADMIN` ou `OPERATOR` |
| `GET`            | `/api/v1/jobs/{id}`                          | autenticado                      |
| `POST`           | `/api/v1/jobs/{id}/approve`                  | `ADMIN`                          |
| `POST`           | `/api/v1/jobs/{id}/cancel`                   | `ADMIN` ou `OPERATOR`            |
| `GET`            | `/api/v1/jobs/servers/{id}/metrics`          | autenticado                      |
| `GET`            | `/api/v1/jobs/servers/{id}/disks`            | autenticado                      |
| `GET`            | `/api/v1/jobs/servers/{id}/apt-updates`      | autenticado                      |
| `GET`            | `/api/v1/audit-events`                       | `ADMIN`                          |
| `GET`            | `/api/v1/health`, `/live`, `/ready`          | público                          |

`DELETE /servers/{id}` desativa logicamente o servidor (`enabled=false`, status `MAINTENANCE`) e preserva o histórico.

## Fases concluídas

### Fase 0

- [x] Monorepo com workspaces `backend` e `frontend`
- [x] ESLint, Prettier e TypeScript configurados
- [x] PostgreSQL local validado e banco `lsm` criado
- [x] `.env.example` sem segredos reais
- [x] CI com lint, typecheck e testes
- [x] Healthcheck básico da API
- [x] Layout inicial React com TanStack Query

### Fase 1 — Fundação do backend

- [x] Prisma com usuários, grupos, identidades SSH, servidores e auditoria
- [x] Migration inicial aplicada e seed do administrador
- [x] Login JWT em cookie HttpOnly e logout auditado
- [x] RBAC `ADMIN`/`OPERATOR`/`VIEWER` com guard global
- [x] CRUD de usuários e trilha de auditoria
- [x] `/health`, `/health/live` e `/health/ready` com verificação do PostgreSQL

### Fase 2 — SSH e cadastro

- [x] `SshModule` com `ssh2`, timeouts e limite de saída
- [x] Whitelist fixa de comandos e teste de bloqueio
- [x] Validação de fingerprint SHA256 do host
- [x] CRUD de grupos, identidades SSH e servidores
- [x] Teste de conexão com atualização de status e auditoria
- [x] Desativação lógica sem perda de histórico
- [x] Scripts remotos e exemplo de sudoers restrito

Pendente para concluir a F2: teste real com um Ubuntu gerenciado pela VPN (F2.10), usando a chave e o fingerprint do host de verdade.

### Fase 3 — Jobs e monitoramento

- [x] Modelos `Job`, `JobExecution`, `MetricSnapshot`, `DiskSnapshot` e `AptUpdate`
- [x] Fila persistente com claim atômico `FOR UPDATE SKIP LOCKED` em transação
- [x] Worker com polling a cada 10s que reivindica um job por vez
- [x] Processamento de `CONNECTION_TEST`, `METRICS_SNAPSHOT`, `DISK_SNAPSHOT`, `APT_REFRESH`, `APT_UPGRADE` e `REBOOT`
- [x] Registro de execução com `exitCode`, `stdout`, `stderr` e timestamps
- [x] Scheduler periódico (5 min) que enfileira coleta de métricas dos servidores habilitados
- [x] Parsing de `loadavg`, `free -b`, `df -P -B1`, `/proc/uptime`, `/etc/os-release`, `uname -r` e `lscpu`
- [x] Coleta de métricas atualiza hostname, distribuição, versão, kernel e núcleos de CPU
- [x] Serialização segura de `BigInt` nos logs de execução dos jobs
- [x] Endpoints para consultar jobs e snapshots por servidor
- [x] Falha de job registrada sem interromper o worker

Validação do pipeline em execução local: job `CONNECTION_TEST` criado como `PENDING`, reivindicado pelo worker, executado contra `127.0.0.1:2222` e finalizado como `FAILED` com `connect ECONNREFUSED 127.0.0.1:2222` registrado em `JobExecution.stderr`.

### Fase 4 — Dashboard React

- [x] Login com recuperação de sessão via `/auth/me` e proteção de rotas
- [x] Layout responsivo com navegação por papel (`ADMIN`/`OPERATOR`/`VIEWER`)
- [x] Dashboard com cards de status, distribuição e jobs recentes
- [x] Endpoint `GET /dashboard` com indicadores consolidados
- [x] Listagem de servidores com busca, filtro por status e paginação
- [x] Cadastro e edição de servidores em diálogo, com seleção de grupo e identidade SSH
- [x] Detalhe do servidor com métricas, discos, jobs e ações de verificação
- [x] Acompanhamento de job com polling que para em `COMPLETED`/`FAILED`/`CANCELLED`
- [x] Página de jobs com filtros e detalhe com `stdout`/`stderr`
- [x] Auditoria e configurações de grupos/identidades para `ADMIN`
- [x] Ações de mutação ocultas para `VIEWER`
- [x] Serialização de `BigInt` (métricas) como string na API
- [x] Testes de componentes e utilitários com Vitest + Testing Library

Interface disponível em `http://localhost:5173` com `npm run dev:frontend`. O login usa o usuário criado pelo seed.

### Fase 5 — Atualizações APT

- [x] Modelo `AptInventory` por verificação, ligado ao job e ao servidor
- [x] `AptUpdate` com origem do repositório, versão atual/candidata e flag de segurança
- [x] Parser de `LC_ALL=C apt list --upgradable` com suporte a multiarch
- [x] Classificação de segurança exclusivamente pela origem `*-security`
- [x] Operação `APT_REFRESH` executa `apt-get update`, coleta inventário e detecta reboot pendente
- [x] Detecção de `/var/run/reboot-required` e atualização de `rebootRequired` do servidor
- [x] Endpoints `GET /updates`, `GET /servers/{id}/updates` e `POST /servers/{id}/apt-refresh`
- [x] Dashboard com total de pacotes, atualizações de segurança e reboots pendentes
- [x] Tela **Atualizações** com filtro de segurança e resumo por servidor
- [x] Seção de atualizações no detalhe do servidor, com versões, origem e paginação
- [x] Testes do parser com saídas de Ubuntu 22.04 e 24.04

Validação local com inventário sintético: 3 pacotes, 2 de segurança, reboot pendente; `GET /servers/{id}/updates?securityOnly=true` retornou apenas os 2 pacotes `*-security` e o dashboard agregou `securityUpdates: 2`. O refresh real depende dos scripts `lsm-apt-*` e do sudoers instalados no servidor gerenciado.

### Fase 6 — Manutenção, auditoria e alertas

- [x] Fluxo de aprovação para `APT_UPGRADE` e `REBOOT`: `OPERATOR` solicita, `ADMIN` aprova
- [x] Job crítico solicitado por `ADMIN` é autoaprovado
- [x] Bloqueio de operação crítica concorrente no mesmo servidor
- [x] Cancelamento permitido apenas em `PENDING`
- [x] Scripts `lsm-apt-upgrade --confirmed` e `lsm-reboot --confirmed`
- [x] `job_execution.attempt` e histórico de stdout/stderr/exitCode
- [x] Tela **Manutenção** com confirmação e aviso de aprovação
- [x] Tela **Histórico** com filtros por status/tipo/servidor
- [x] Auditoria com filtros por usuário, ação, servidor e período
- [x] Alerta de uso de disco acima de `DISK_ALERT_PERCENT`
- [x] Retenção diária configurável por `RETENTION_DAYS`
- [x] Testes de aprovação, conflito e cancelamento

### Fase 7 — Hardening e deploy

- [x] Nginx com TLS, SPA React, proxy `/api/` e headers de segurança
- [x] Bind da porta 443 somente no IP da VPN (`VPN_BIND_IP`)
- [x] Script de firewall VPN-only
- [x] `docker-compose.prod.yml` com PostgreSQL sem porta publicada
- [x] API não-root, filesystem somente leitura e `/tmp` em tmpfs
- [x] Segredos via Docker secrets e volume somente leitura para chaves SSH
- [x] Scripts de backup e restore do PostgreSQL
- [x] Script de teste de carga leve (20 concorrentes)
- [x] Logs HTTP com `requestId`
- [x] Runbook de instalação, operação e recuperação
- [x] Checklist final de segurança

Interface disponível em `http://localhost:5173` com `npm run dev:frontend`. Em produção, o Nginx serve o build e faz proxy da API em `https://<SERVER_NAME>/api/v1`.

Deploy de produção:

```bash
cp .env.production.example .env.production
mkdir -p secrets secrets/ssh
# crie secrets/postgres_password, secrets/jwt_secret e copie as chaves SSH
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

Pendências P1 registradas no plano: testes de integração com Testcontainers (F1.11) e validação de restore/load em ambiente de produção real (scripts entregues em `deploy/scripts`).

## Próximos passos

Versão 1.0 entregue em código. Para produção, falta executar o runbook no host VPN real, validar TLS/backup/restore e rodar o teste de carga com os 20 servidores do ambiente.

## Documentação

- [`docs/especificacao.md`](docs/especificacao.md) — arquitetura, banco, API e segurança
- [`docs/plano-de-desenvolvimento.md`](docs/plano-de-desenvolvimento.md) — fases, tarefas, estimativas e critérios de aceite
- [`docs/manual-identidade-ssh.md`](docs/manual-identidade-ssh.md) — manual de criação de identidade SSH
- [`docs/runbook.md`](docs/runbook.md) — instalação, backup, restore e recuperação
- [`docs/checklist-seguranca.md`](docs/checklist-seguranca.md) — revisão final de segurança
