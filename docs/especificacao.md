# Linux Server Manager — Especificação técnica

## 1. Objetivo e escopo

O **Linux Server Manager (LSM)** é uma aplicação web centralizada para administrar um pequeno parque de servidores Ubuntu. A gestão é feita **sem agentes instalados nos servidores monitorados**: o backend inicia conexões SSH diretas pela VPN, executa apenas comandos autorizados, interpreta as respostas e persiste o histórico no PostgreSQL.

**Escopo suportado:** de 5 a 20 servidores Ubuntu em uma rede privada VPN.

**Fora de escopo nesta versão:** Kubernetes, Kafka, Redis, agentes locais, exposição da interface fora da VPN e execução arbitrária de comandos remotos.

O projeto deve nascer preparado para crescer, mas sem introduzir complexidade distribuída antes dela ser necessária.

---

## 2. Premissas e requisitos

| Requisito | Definição |
| --- | --- |
| Escala | 5 a 20 servidores Ubuntu, um único servidor central |
| Acesso | Interface disponível somente pela VPN, via HTTPS |
| Comunicação remota | SSH de saída pela VPN, sem agentes nos hosts |
| Banco | PostgreSQL como fonte de verdade de cadastro, métricas, jobs e auditoria |
| Histórico | Snapshots imutáveis por verificação; nunca sobrescrever a última leitura |
| Concorrência | No máximo 5 conexões SSH simultâneas |
| Segurança | Chave pública, validação de fingerprint, proibição de root e whitelist de comandos |
| Resiliência | Jobs persistidos, retry para falhas transitórias e timeouts configuráveis |
| Observabilidade | Logs estruturados, healthchecks e auditoria de todas as operações |

---

## 3. Decisões técnicas consolidadas

| Camada | Tecnologia | Justificativa |
| --- | --- | --- |
| Frontend | **React 18 + Vite + TypeScript** | SPA leve, build rápido e tipagem de ponta a ponta |
| UI | **Tailwind CSS + shadcn/ui** | Componentes acessíveis, customizáveis e sem acoplamento a um design system pesado |
| Estado/consultas | **TanStack Query** | Cache, refetch e polling declarativo para jobs assíncronos |
| Roteamento | **React Router** | Rotas administrativas simples, sem necessidade de SSR |
| Backend | **Node.js + NestJS** | Modularidade por domínio, DI, guards, interceptors e validação nativa |
| SSH | **ssh2** | Conexões SSH em Node puro, com `hostVerifier` para fingerprint e controle de timeouts |
| Banco | **PostgreSQL 16** | Integridade referencial, JSONB, enums, `SKIP LOCKED` e consultas analíticas |
| ORM/Migrações | **Prisma** | Schema tipado e migrations versionadas no repositório |
| Agendamento | **@nestjs/schedule** | Cronjobs simples, suficientes para 5 a 20 servidores |
| Fila | **Tabela PostgreSQL + `FOR UPDATE SKIP LOCKED`** | Fila persistida sem Redis ou Kafka |
| Autenticação | **Passport + JWT em cookie HttpOnly** | Sessão segura no navegador e RBAC no backend |
| Proxy | **Nginx** | TLS, frontend estático e proxy reverso da API |
| Deploy | **Docker Compose** | Três serviços: Nginx, API/Worker e PostgreSQL |

---

## 4. Arquitetura

### 4.1 Visão geral

```mermaid
flowchart LR
    OP[Operador<br/>conectado à VPN] --> NG[Nginx<br/>HTTPS / VPN]
    NG --> FE[React SPA<br/>Vite + TypeScript]
    NG --> API[NestJS<br/>API + Scheduler + Workers]
    API --> DB[(PostgreSQL)]
    API --> SSH[SSH Manager<br/>ssh2]
    SSH --> U1[Ubuntu 01<br/>SSH/22]
    SSH --> U2[Ubuntu 02<br/>SSH/22]
    SSH --> UN[Ubuntu 03–20<br/>SSH/22]
```

- O Nginx serve o build do React e faz proxy de `/api/v1` para o NestJS.
- O backend não expõe portas públicas; todo acesso passa pelo Nginx na interface VPN.
- O PostgreSQL não é publicado na rede; só o container da API o acessa.
- Os servidores monitorados precisam apenas manter a porta SSH/22 aberta para a VPN.

### 4.2 Fluxo de uma verificação

1. O scheduler identifica o servidor e o tipo de verificação.
2. O módulo `jobs` cria ou atualiza um registro persistido com status `PENDING`.
3. Um worker adquire o job usando `FOR UPDATE SKIP LOCKED` e marca `RUNNING`.
4. O `SshModule` abre a conexão, valida o fingerprint e executa um comando da whitelist.
5. O módulo de domínio interpreta a saída (`monitoring`, `updates`, etc.).
6. Os resultados são gravados como snapshots no PostgreSQL.
7. O status do servidor e do job é atualizado; o React reflete a mudança via polling.

---

## 5. Segurança e isolamento

### 5.1 Rede

- O Nginx escuta somente no IP da interface VPN.
- O firewall permite HTTP/HTTPS apenas na sub-rede VPN.
- A saída SSH do backend é restrita aos endereços dos servidores gerenciados.
- O PostgreSQL permanece em rede interna do Docker Compose, sem `ports` publicados.
- Nenhum servidor monitorado precisa abrir portas adicionais.

> Esconder o endereço do painel não é suficiente. A restrição deve existir no firewall e na configuração de bind do Nginx.

### 5.2 Autenticação no painel

- Login com e-mail e senha; hash armazenado com `argon2` ou `bcrypt`.
- JWT assinado, enviado em cookie `HttpOnly`, `Secure` e `SameSite=Strict`.
- papéis: `ADMIN`, `OPERATOR` e `VIEWER`.
- `VIEWER`: somente leitura.
- `OPERATOR`: leitura + monitoramento + solicitação de manutenção.
- `ADMIN`: administração de usuários, grupos, servidores e aprovação de operações críticas.
- Guards do NestJS aplicam as regras por rota; o frontend esconde ações não permitidas, mas não é a camada de autorização.

### 5.3 Segurança SSH

- Usuário remoto exclusivo: `servermanager`.
- Autenticação somente por chave pública; login por senha desabilitado.
- `PermitRootLogin no` nos servidores gerenciados.
- Fingerprint esperado cadastrado por servidor/identidade e validado no `hostVerifier` do `ssh2`.
- Comandos permitidos são uma whitelist explícita; nenhuma string do usuário é concatenada diretamente.
- Operações administrativas usam scripts com argumentos fixos e validação.

Exemplo conceitual de sudoers restrito:

```sudoers
servermanager ALL=(root) NOPASSWD: /usr/local/sbin/lsm-apt-refresh
servermanager ALL=(root) NOPASSWD: /usr/local/sbin/lsm-upgrade --confirmed
servermanager ALL=(root) NOPASSWD: /usr/local/sbin/lsm-reboot --confirmed
```

> Não autorizar `apt-get` ou `systemctl` diretamente: eles aceitam parâmetros amplos demais. Os scripts `lsm-*` devem validar argumentos, registrar logs locais e aceitar apenas operações previstas nesta especificação.

### 5.4 Segredos

- A chave privada fica em volume somente leitura (`/run/secrets/lsm_ssh`), fora do banco e fora da imagem.
- O PostgreSQL armazena apenas `private_key_ref` e `public_key_fingerprint`.
- A URL do banco, segredos JWT e caminhos de chaves são injetados por variáveis de ambiente/Docker secrets.
- Nenhum segredo é versionado no repositório.

---

## 6. Comunicação SSH e comandos

### 6.1 Comandos de monitoramento

| Informação | Comando | Observação |
| --- | --- | --- |
| Sistema operacional | `cat /etc/os-release` | Parse de `ID` e `VERSION_ID` |
| Hostname | `hostname` | Atualiza `managed_server.hostname` |
| Kernel | `uname -r` | Atualiza `managed_server.kernel_version` |
| CPU | `lscpu` | Extrai a quantidade de cores |
| Memória | `free -b` | Valores em bytes |
| Carga | `cat /proc/loadavg` | `load_1m`, `load_5m`, `load_15m` |
| Disco | `df -P -B1` | Uma linha por mount point |
| Uptime | `cat /proc/uptime` | Primeiro campo em segundos |
| Reinicialização pendente | `test -f /var/run/reboot-required` | Código de saída `0` indica pendência |
| Atualizações APT | `apt list --upgradable` | Executar após atualização dos índices |

### 6.2 Atualizações APT

A listagem de pacotes depende dos índices locais. Por isso:

1. `lsm-apt-refresh` executa `apt-get update` periodicamente (a cada 6 horas).
2. A operação atualiza apenas índices; não instala pacotes.
3. `apt list --upgradable` é executado em seguida para gerar o inventário.
4. A classificação como segurança considera a origem do pacote, especialmente repositórios `*-security`, em vez de marcar toda atualização como de segurança.

### 6.3 Resultado padronizado

O `SshModule` retorna sempre o mesmo formato para o módulo chamador:

```ts
export interface CommandResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  startedAt: Date;
  finishedAt: Date;
}
```

O módulo SSH não conhece regras de negócio: ele conecta, valida, executa um comando autorizado e devolve o resultado. A interpretação fica nos módulos `monitoring` e `updates`.

---

## 7. Modelo de dados PostgreSQL

O schema é definido em `backend/prisma/schema.prisma` e versionado com Prisma Migrate. O SQL abaixo representa o resultado esperado das migrations.

Decisões:

- Identificadores `UUID` gerados por `gen_random_uuid()`.
- Timestamps sempre `TIMESTAMPTZ`.
- Histórico em snapshots: cada verificação gera novas linhas; nada é sobrescrito.
- O dashboard considera sempre a última verificação concluída com sucesso.

### 7.1 Enums e função auxiliar

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE user_role AS ENUM ('ADMIN', 'OPERATOR', 'VIEWER');
CREATE TYPE server_status AS ENUM ('UNKNOWN', 'ONLINE', 'OFFLINE', 'DEGRADED', 'MAINTENANCE');
CREATE TYPE check_type AS ENUM ('CONNECTIVITY', 'METRICS', 'DISK', 'UPTIME', 'APT_UPDATE', 'REBOOT_REQUIRED');
CREATE TYPE check_status AS ENUM ('RUNNING', 'SUCCESS', 'FAILED');
CREATE TYPE operation_type AS ENUM ('CHECK', 'APT_REFRESH', 'UPGRADE', 'REBOOT');
CREATE TYPE job_status AS ENUM ('PENDING', 'RUNNING', 'SUCCESS', 'FAILED', 'CANCELLED');

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
```

### 7.2 Tabelas

```sql
CREATE TABLE app_user (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email         VARCHAR(255) NOT NULL UNIQUE,
    display_name  VARCHAR(120) NOT NULL,
    password_hash TEXT NOT NULL,
    role          user_role NOT NULL DEFAULT 'VIEWER',
    enabled       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_app_user_updated_at
BEFORE UPDATE ON app_user
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE server_group (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    priority    INTEGER NOT NULL DEFAULT 100,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE ssh_identity (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                  VARCHAR(100) NOT NULL UNIQUE,
    remote_username       VARCHAR(100) NOT NULL,
    private_key_ref       VARCHAR(500) NOT NULL,
    public_key_fingerprint VARCHAR(255) NOT NULL,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE managed_server (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id            UUID REFERENCES server_group(id) ON DELETE SET NULL,
    identity_id         UUID NOT NULL REFERENCES ssh_identity(id) ON DELETE RESTRICT,
    name                VARCHAR(100) NOT NULL UNIQUE,
    hostname            VARCHAR(255),
    address             VARCHAR(255) NOT NULL,
    ssh_port            INTEGER NOT NULL DEFAULT 22 CHECK (ssh_port BETWEEN 1 AND 65535),
    ssh_username        VARCHAR(100) NOT NULL,
    distribution        VARCHAR(100),
    distribution_version VARCHAR(50),
    kernel_version      VARCHAR(100),
    status              server_status NOT NULL DEFAULT 'UNKNOWN',
    enabled             BOOLEAN NOT NULL DEFAULT TRUE,
    last_seen_at        TIMESTAMPTZ,
    last_check_at       TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (address, ssh_port)
);

CREATE TRIGGER trg_managed_server_updated_at
BEFORE UPDATE ON managed_server
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX idx_managed_server_group ON managed_server(group_id);
CREATE INDEX idx_managed_server_enabled_status ON managed_server(status) WHERE enabled;

CREATE TABLE server_check (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    server_id     UUID NOT NULL REFERENCES managed_server(id) ON DELETE CASCADE,
    check_type    check_type NOT NULL,
    status        check_status NOT NULL DEFAULT 'RUNNING',
    started_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at   TIMESTAMPTZ,
    error_message TEXT,
    CHECK (finished_at IS NULL OR finished_at >= started_at)
);

CREATE INDEX idx_server_check_server_started
ON server_check(server_id, started_at DESC);

CREATE TABLE server_metrics (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    check_id             UUID NOT NULL UNIQUE REFERENCES server_check(id) ON DELETE CASCADE,
    cpu_cores            INTEGER CHECK (cpu_cores > 0),
    load_1m              NUMERIC(10,2),
    load_5m              NUMERIC(10,2),
    load_15m             NUMERIC(10,2),
    memory_total_bytes   BIGINT CHECK (memory_total_bytes >= 0),
    memory_used_bytes    BIGINT CHECK (memory_used_bytes >= 0),
    memory_available_bytes BIGINT CHECK (memory_available_bytes >= 0),
    uptime_seconds       BIGINT CHECK (uptime_seconds >= 0)
);

CREATE TABLE filesystem_snapshot (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    check_id       UUID NOT NULL REFERENCES server_check(id) ON DELETE CASCADE,
    filesystem     VARCHAR(255),
    mount_point    VARCHAR(255) NOT NULL,
    total_bytes    BIGINT CHECK (total_bytes >= 0),
    used_bytes     BIGINT CHECK (used_bytes >= 0),
    available_bytes BIGINT CHECK (available_bytes >= 0),
    usage_percent  NUMERIC(5,2),
    UNIQUE (check_id, mount_point)
);

CREATE TABLE package_update (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    server_id         UUID NOT NULL REFERENCES managed_server(id) ON DELETE CASCADE,
    check_id          UUID NOT NULL REFERENCES server_check(id) ON DELETE CASCADE,
    package_name      VARCHAR(255) NOT NULL,
    installed_version VARCHAR(255),
    available_version VARCHAR(255),
    repository        VARCHAR(500),
    security_update   BOOLEAN NOT NULL DEFAULT FALSE,
    discovered_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (check_id, package_name)
);

CREATE INDEX idx_package_update_server_discovered
ON package_update(server_id, discovered_at DESC);

CREATE INDEX idx_package_update_security
ON package_update(server_id, security_update) WHERE security_update;

CREATE TABLE maintenance_job (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    server_id    UUID NOT NULL REFERENCES managed_server(id) ON DELETE CASCADE,
    operation    operation_type NOT NULL,
    status       job_status NOT NULL DEFAULT 'PENDING',
    requested_by UUID NOT NULL REFERENCES app_user(id) ON DELETE RESTRICT,
    approved_by  UUID REFERENCES app_user(id) ON DELETE SET NULL,
    requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    approved_at  TIMESTAMPTZ,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (status <> 'RUNNING' OR approved_at IS NOT NULL)
);

CREATE TRIGGER trg_maintenance_job_updated_at
BEFORE UPDATE ON maintenance_job
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX idx_maintenance_job_pending
ON maintenance_job(requested_at) WHERE status = 'PENDING';

CREATE INDEX idx_maintenance_job_server
ON maintenance_job(server_id, created_at DESC);

CREATE TABLE job_execution (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id        UUID NOT NULL REFERENCES maintenance_job(id) ON DELETE CASCADE,
    attempt       INTEGER NOT NULL DEFAULT 1,
    status        job_status NOT NULL,
    started_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at   TIMESTAMPTZ,
    exit_code     INTEGER,
    stdout        TEXT,
    stderr        TEXT,
    error_message TEXT,
    UNIQUE (job_id, attempt)
);

CREATE TABLE audit_event (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id   UUID REFERENCES app_user(id) ON DELETE SET NULL,
    server_id  UUID REFERENCES managed_server(id) ON DELETE SET NULL,
    job_id     UUID REFERENCES maintenance_job(id) ON DELETE SET NULL,
    action     VARCHAR(80) NOT NULL,
    details    JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_event_created ON audit_event(created_at DESC);
CREATE INDEX idx_audit_event_server ON audit_event(server_id, created_at DESC);
```

### 7.3 Consulta do dashboard

Exemplo de como buscar a última métrica concluída por servidor:

```sql
SELECT DISTINCT ON (ch.server_id)
    s.id AS server_id,
    s.name,
    s.status,
    m.load_1m,
    m.memory_used_bytes,
    m.memory_total_bytes,
    ch.started_at
FROM managed_server s
JOIN server_check ch ON ch.server_id = s.id
JOIN server_metrics m ON m.check_id = ch.id
WHERE s.enabled
  AND ch.check_type = 'METRICS'
  AND ch.status = 'SUCCESS'
ORDER BY ch.server_id, ch.started_at DESC;
```

### 7.4 Retenção

- Métricas, discos e inventários: 90 dias.
- Eventos de auditoria: 365 dias.
- Limpeza executada por cronjob configurável; nunca remove `maintenance_job` com status `RUNNING`.

---

## 8. Organização do backend NestJS

Arquitetura modular por domínio (*feature modules*), evitando grandes pastas genéricas de controllers/services/repositories.

```text
linux-server-manager/
│
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── migrations/
│   ├── src/
│   │   ├── main.ts
│   │   ├── app.module.ts
│   │   ├── config/
│   │   ├── prisma/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── servers/
│   │   ├── ssh/
│   │   ├── monitoring/
│   │   ├── updates/
│   │   ├── maintenance/
│   │   ├── jobs/
│   │   ├── dashboard/
│   │   ├── audit/
│   │   ├── scheduler/
│   │   └── common/
│   ├── test/
│   └── Dockerfile
│
├── frontend/
│   ├── src/
│   │   ├── main.tsx
│   │   ├── app/
│   │   │   ├── router.tsx
│   │   │   ├── providers.tsx
│   │   │   └── layout/
│   │   ├── features/
│   │   │   ├── dashboard/
│   │   │   ├── servers/
│   │   │   ├── monitoring/
│   │   │   ├── updates/
│   │   │   ├── maintenance/
│   │   │   ├── history/
│   │   │   ├── audit/
│   │   │   └── settings/
│   │   ├── components/ui/
│   │   ├── hooks/
│   │   └── lib/
│   │       ├── api.ts
│   │       └── queryClient.ts
│   ├── index.html
│   ├── vite.config.ts
│   └── Dockerfile
│
├── deploy/
│   ├── docker-compose.yml
│   ├── nginx/
│   └── scripts/
│
└── docs/
    └── especificacao.md
```

### 8.1 Responsabilidades dos módulos

| Módulo | Responsabilidade |
| --- | --- |
| `auth` | Login, JWT, cookie seguro e guards de papel |
| `users` | Usuários do painel e RBAC |
| `servers` | CRUD de servidores e grupos, teste de conexão |
| `ssh` | Conexões, fingerprint, timeouts e execução da whitelist |
| `monitoring` | CPU, memória, disco, carga, uptime e disponibilidade |
| `updates` | Índices APT, inventário e classificação de segurança |
| `maintenance` | Upgrade e reboot, com aprovação e bloqueio de conflitos |
| `jobs` | Fila persistida, workers, tentativas e estados |
| `dashboard` | Indicadores consolidados |
| `audit` | Registro estruturado de ações |
| `scheduler` | Cronjobs e rotinas de limpeza |
| `prisma` | Acesso ao banco e transações |
| `common` | Filtros, interceptors, validação e tratamento de erros |

---

## 9. Organização do frontend React

### 9.1 Convenções

- SPA com Vite, React Router e TypeScript.
- TanStack Query para todas as chamadas à API; nenhum estado de servidor em stores globais.
- React Hook Form + Zod para formulários de cadastro e edição.
- Tailwind CSS + shadcn/ui para layout, tabelas, diálogos e formulários.
- `lib/api.ts` centraliza `baseURL`, credenciais do cookie e tratamento de erros.
- Ações de manutenção exigem diálogo de confirmação com o nome do servidor.

### 9.2 Telas

1. **Dashboard:** servidores online, alertas, atualizações pendentes e jobs ativos.
2. **Servidores:** listagem, cadastro, edição, grupos e teste de conexão.
3. **Detalhes do servidor:** sistema, CPU, RAM, discos, uptime e histórico recente.
4. **Monitoramento:** gráficos de carga, memória e uso de disco por período.
5. **Atualizações:** inventário de pacotes, versões e atualizações de segurança.
6. **Manutenção:** solicitação de `apt-refresh`, `upgrade` e `reboot`.
7. **Histórico:** verificações, execuções e falhas.
8. **Auditoria:** quem executou o quê, quando e com qual resultado.
9. **Configurações:** intervalos, limites de alerta, grupos e usuários.

### 9.3 Polling de jobs

Enquanto existir operação ativa, o frontend consulta o job a cada 2 segundos:

```ts
const jobQuery = useQuery({
  queryKey: ['job', jobId],
  queryFn: () => api.getJob(jobId),
  refetchInterval: (query) =>
    ['PENDING', 'RUNNING'].includes(query.state.data?.status) ? 2000 : false,
});
```

WebSocket/SSE pode ser avaliado em evolução futura; não é necessário para a versão 1.

---

## 10. Agendamento e processamento de jobs

### 10.1 Frequências iniciais

| Verificação | Frequência | Tipo |
| --- | --- | --- |
| Conectividade SSH | 1 minuto | `CONNECTIVITY` |
| CPU e memória | 5 minutos | `METRICS` |
| Espaço em disco | 5 minutos | `DISK` |
| Uptime e kernel | 15 minutos | `UPTIME` |
| Índices APT + inventário | 6 horas | `APT_UPDATE` |
| Reinicialização pendente | 6 horas | `REBOOT_REQUIRED` |

### 10.2 Controle de execução

- Máximo de 5 conexões SSH simultâneas, configurável por `WORKER_CONCURRENCY`.
- Timeout de conexão: 10 segundos.
- Timeout de comando: 60 segundos por padrão, configurável por operação.
- Retry automático apenas para falhas transitórias; no máximo 3 tentativas.
- Uma operação de manutenção por servidor por vez.
- `apt upgrade` e `reboot` exigem aprovação e nunca são cancelados após iniciados.
- Estados persistidos: `PENDING`, `RUNNING`, `SUCCESS`, `FAILED`, `CANCELLED`.

### 10.3 Aquisição de jobs

Os workers leem jobs pendentes direto do PostgreSQL com `SKIP LOCKED`, evitando processamento duplicado:

```sql
UPDATE maintenance_job
SET status = 'RUNNING', updated_at = now()
WHERE id = (
    SELECT id
    FROM maintenance_job
    WHERE status = 'PENDING'
    ORDER BY requested_at
    FOR UPDATE SKIP LOCKED
    LIMIT 1
)
RETURNING id, server_id, operation;
```

Para impedir operações conflitantes no mesmo servidor, o worker usa um lock lógico:

```sql
SELECT pg_try_advisory_lock(hashtext(:server_id::text)) AS acquired;
```

Se `acquired` for `false`, o job permanece `PENDING` e é tentado novamente. O lock é liberado ao final da execução.

---

## 11. API REST

Base path: `/api/v1`. Respostas em JSON. Operações demoradas retornam `202 Accepted` com `jobId`.

| Método | Endpoint | Descrição |
| --- | --- | --- |
| POST | `/auth/login` | Autentica e define cookie JWT |
| POST | `/auth/logout` | Invalida a sessão |
| GET | `/auth/me` | Usuário autenticado e permissões |
| GET | `/users` | Lista usuários (`ADMIN`) |
| POST | `/users` | Cria usuário (`ADMIN`) |
| GET | `/server-groups` | Lista grupos |
| POST | `/server-groups` | Cria grupo (`ADMIN`) |
| GET | `/dashboard` | Indicadores consolidados |
| GET | `/servers` | Lista servidores com paginação e filtros |
| POST | `/servers` | Cadastra servidor |
| GET | `/servers/{id}` | Detalhes do servidor |
| PATCH | `/servers/{id}` | Atualiza cadastro |
| DELETE | `/servers/{id}` | Desativa servidor |
| POST | `/servers/{id}/test-connection` | Testa SSH e fingerprint |
| GET | `/servers/{id}/metrics` | Histórico de métricas |
| GET | `/servers/{id}/disks` | Histórico de partições |
| GET | `/servers/{id}/updates` | Último inventário de pacotes |
| POST | `/servers/{id}/check` | Solicita verificação |
| POST | `/servers/{id}/apt-refresh` | Atualiza índices APT |
| POST | `/servers/{id}/updates` | Solicita upgrade |
| POST | `/servers/{id}/reboot` | Solicita reboot |
| GET | `/jobs` | Lista jobs com filtros |
| GET | `/jobs/{id}` | Detalhes e execuções do job |
| GET | `/audit-events` | Eventos de auditoria |
| GET | `/health` | Liveness/readiness |

Exemplo de resposta assíncrona:

```json
{
  "jobId": "8e1c0f8a-7c2d-4b0e-9a11-2b7f5d6c0a44",
  "status": "PENDING",
  "serverId": "3f7a9c21-6d5e-49b8-9f0a-1c2d3e4f5a6b",
  "operation": "UPGRADE"
}
```

Paginação padrão: `?page=1&pageSize=20`. Filtros comuns: `status`, `groupId`, `from`, `to`, `securityUpdate`.

---

## 12. Deploy

### 12.1 Serviços Docker Compose

| Serviço | Função |
| --- | --- |
| `nginx` | Serve o build do React, termina TLS e faz proxy de `/api/v1` |
| `api` | NestJS com HTTP, scheduler e workers na mesma imagem |
| `postgres` | Banco persistente, sem publicação de porta |

A separação em um container `worker` exclusivo é possível no futuro sem alterar regras de negócio. Para 5 a 20 servidores, um único processo NestJS já é suficiente.

### 12.2 Configuração mínima

```yaml
services:
  nginx:
    image: nginx:alpine
    ports:
      - "10.10.0.5:443:443"
    volumes:
      - ./nginx/conf.d:/etc/nginx/conf.d:ro
      - ./nginx/certs:/etc/nginx/certs:ro
      - frontend-dist:/usr/share/nginx/html:ro
    depends_on:
      - api

  api:
    build: ./backend
    environment:
      DATABASE_URL: postgresql://lsm:${POSTGRES_PASSWORD}@postgres:5432/lsm
      JWT_SECRET_FILE: /run/secrets/lsm_jwt
      SSH_KEY_DIR: /run/secrets/ssh
      WORKER_CONCURRENCY: "5"
    volumes:
      - ./secrets:/run/secrets:ro
    depends_on:
      postgres:
        condition: service_healthy

  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: lsm
      POSTGRES_USER: lsm
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    volumes:
      - postgres-data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U lsm -d lsm"]
      interval: 10s
      timeout: 5s
      retries: 5

volumes:
  postgres-data:
  frontend-dist:
```

Na inicialização da API: `prisma migrate deploy` e depois startup do NestJS. Containers executam com usuário não-root.

---

## 13. Observabilidade e qualidade

- Logs estruturados com Pino e `requestId` propagado por interceptor.
- Auditoria registrada para login, cadastro, teste SSH, check, refresh APT, upgrade, reboot e aprovações.
- Healthchecks: `/health/live` e `/health/ready` (ready valida PostgreSQL).
- Testes unitários para parsers de `lscpu`, `free`, `df`, `loadavg` e `os-release`.
- Testes de integração com PostgreSQL via Testcontainers.
- Testes do `SshModule` com servidor SSH fake, validando fingerprint, timeout e whitelist.
- CI: lint, typecheck, testes e build das duas aplicações.

---

## 14. Plano de implementação

> Versão detalhada com cronograma, dependências, critérios de aceite e estimativas: [`plano-de-desenvolvimento.md`](./plano-de-desenvolvimento.md).

### Etapa 1 — Fundação

- Criar monorepo com `backend/` e `frontend/`.
- Configurar NestJS, Prisma, PostgreSQL e migrations.
- Implementar autenticação JWT, RBAC e usuários.
- Implementar cadastro de servidores e grupos.
- Implementar `SshModule` com whitelist, fingerprint e timeouts.
- Validar conexão com um servidor Ubuntu real.

**Entrega:** fundação funcional.

### Etapa 2 — Monitoramento e dashboard

- Implementar checks de CPU, memória, disco, carga, uptime e disponibilidade.
- Persistir snapshots por verificação.
- Implementar scheduler e workers com concorrência limitada.
- Criar dashboard React com TanStack Query.

**Entrega:** primeiro MVP funcional.

### Etapa 3 — Atualizações

- Implementar `apt-refresh` e inventário de pacotes.
- Classificar atualizações de segurança pela origem do repositório.
- Detectar reinicialização pendente.
- Implementar upgrade com aprovação, job assíncrono e histórico.

**Entrega:** gerenciamento remoto de atualizações.

### Etapa 4 — Administração e acabamento

- Implementar reboot remoto com confirmação.
- Implementar alertas de disco e indisponibilidade.
- Finalizar auditoria, limpeza de dados e permissões.
- Configurar Nginx, TLS, firewall e Docker Compose definitivos.
- Executar testes de segurança e carga.

**Entrega:** versão 1.0.

---

## 15. Decisões técnicas finais

| Decisão | Escolha |
| --- | --- |
| Arquitetura | Monólito modular, API + workers no mesmo processo |
| Frontend | React + Vite + TypeScript |
| UI | Tailwind CSS + shadcn/ui |
| Consultas no cliente | TanStack Query |
| Backend | Node.js + NestJS |
| SSH | ssh2, sem agentes |
| Autenticação remota | Chave pública, fingerprint validado |
| Banco | PostgreSQL 16 |
| ORM | Prisma com migrations versionadas |
| Histórico | Snapshots por verificação |
| Agendamento | @nestjs/schedule |
| Fila | PostgreSQL com `SKIP LOCKED` |
| Concorrência | 5 servidores simultâneos |
| Atualização | Sob aprovação, job assíncrono |
| Reinicialização | Sob aprovação, job assíncrono |
| Deploy | Docker Compose, três serviços |
| Acesso | Exclusivamente VPN, HTTPS obrigatório |

---

## 16. Próximos passos

Esta especificação consolida arquitetura, dados, segurança, API, frontend e plano de entrega em um único documento.

Quando a implementação for iniciada, os próximos artefatos são:

1. Estrutura inicial do monorepo `backend/` + `frontend/`.
2. `prisma/schema.prisma` e primeira migration.
3. Módulos `auth`, `servers` e `ssh` funcionais.
4. Build do React servido pelo Nginx com proxy da API.
5. Docker Compose de desenvolvimento e de produção.

Nome do produto: **Linux Server Manager**. Identificador técnico: **lsm**.
