# Plano de desenvolvimento — Linux Server Manager

Este plano detalha a execução da especificação definida em [`especificacao.md`](./especificacao.md).

**Stack:** React + Vite + TypeScript no frontend, NestJS no backend, PostgreSQL com Prisma, SSH via `ssh2`, Docker Compose e acesso exclusivo pela VPN.

**Estimativas:** baseadas em **1 desenvolvedor**. Ajustar conforme disponibilidade, conhecimento prévio de NestJS/Prisma e quantidade real de servidores no ambiente de testes.

---

## 1. Visão geral das fases

| Fase | Nome | Resultado principal | Estimativa |
| --- | --- | --- | --- |
| F0 | Preparação | Repositório, ambiente e CI funcionando | 1–2 dias |
| F1 | Fundação do backend | Auth, RBAC, banco e migrations | 4–5 dias |
| F2 | SSH e cadastro | Servidores, grupos e conexão real validada | 4–5 dias |
| F3 | Jobs e monitoramento | Scheduler, workers e snapshots | 6–8 dias |
| F4 | Dashboard React | MVP visual funcional | 4–5 dias |
| F5 | Atualizações APT | Inventário, segurança e refresh | 4–5 dias |
| F6 | Manutenção e auditoria | Upgrade, reboot, histórico e alertas | 5–6 dias |
| F7 | Hardening e deploy | Produção VPN-only, testes e runbook | 4–5 dias |

**Total estimado:** 32–41 dias de desenvolvimento.

### Marcos

| Marco | Fase | Critério de aceite |
| --- | --- | --- |
| M0 — Ambiente pronto | F0 | `docker compose up` sobe Postgres, API e frontend |
| M1 — Backend base seguro | F1 | Login, `/auth/me` e RBAC funcionando |
| M2 — SSH confiável | F2 | Teste SSH real com fingerprint validado |
| M3 — Primeiro MVP | F3 + F4 | Dashboard mostra métricas de servidores reais |
| M4 — Gestão de updates | F5 | Inventário APT com classificação de segurança |
| M5 — Versão 1.0 | F6 + F7 | Deploy VPN-only, auditoria e testes finais OK |

---

## 2. Convenções usadas neste plano

- **Complexidade:** `B` baixa, `M` média, `A` alta.
- **Prioridade:** `P0` bloqueante, `P1` importante, `P2` melhoria.
- **DoD** — *Definition of Done*: critério mínimo para considerar a tarefa concluída.
- Toda tarefa só é concluída com:
  - código versionado;
  - lint/typecheck passando;
  - teste relevante adicionado ou atualizado;
  - documentação alterada quando necessário.

---

## 3. Fase 0 — Preparação do repositório

**Objetivo:** criar a base para desenvolvimento iterativo sem travar nas fases seguintes.

### Tarefas

| ID | Tarefa | Prioridade | Complexidade |
| --- | --- | --- | --- |
| F0.1 | Criar estrutura `backend/`, `frontend/`, `deploy/`, `docs/` | P0 | B |
| F0.2 | Configurar `package.json`, scripts, ESLint, Prettier e TypeScript | P0 | B |
| F0.3 | Criar `docker-compose.dev.yml` com PostgreSQL 16 | P0 | B |
| F0.4 | Criar `.env.example` com variáveis sem segredos reais | P0 | B |
| F0.5 | Configurar GitHub Actions: lint, typecheck e test | P1 | M |
| F0.6 | Criar `README.md` com comandos de setup local | P1 | B |

### DoD da fase

- `docker compose -f docker-compose.dev.yml up -d` inicia o PostgreSQL.
- `npm run lint` e `npm run typecheck` executam sem erro nas duas aplicações.
- Nenhuma chave, senha ou token real aparece no repositório.

---

## 4. Fase 1 — Fundação do backend

**Objetivo:** estabelecer NestJS, Prisma, autenticação e autorização antes de qualquer integração SSH.

### Tarefas

| ID | Tarefa | Prioridade | Complexidade |
| --- | --- | --- | --- |
| F1.1 | Inicializar aplicação NestJS com `main.ts` e `AppModule` | P0 | B |
| F1.2 | Configurar `ConfigModule` com validação de env | P0 | M |
| F1.3 | Criar `schema.prisma` com usuários, grupos e enums | P0 | M |
| F1.4 | Gerar primeira migration e aplicar `prisma migrate deploy` | P0 | M |
| F1.5 | Implementar `PrismaModule` e `PrismaService` | P0 | B |
| F1.6 | Implementar `UsersModule` com criação e listagem | P0 | M |
| F1.7 | Implementar `AuthModule` com Passport + JWT em cookie HttpOnly | P0 | A |
| F1.8 | Implementar RBAC: `ADMIN`, `OPERATOR`, `VIEWER` | P0 | M |
| F1.9 | Configurar Pino, exception filter e interceptor de `requestId` | P1 | M |
| F1.10 | Implementar `/health/live` e `/health/ready` | P1 | B |
| F1.11 | Testes de integração de auth com Testcontainers | P1 | A |

### DoD da fase

- `POST /api/v1/auth/login` define cookie seguro e `GET /auth/me` retorna papel do usuário.
- Rota administrativa retorna `403` para `VIEWER`.
- Migration aplica e reverte em banco limpo.
- `/health/ready` falha quando o PostgreSQL está indisponível.

### Riscos

| Risco | Mitigação |
| --- | --- |
| Cookie JWT mal configurado | Testar `HttpOnly`, `Secure`, `SameSite` e expiração explicitamente |
| Schema mudando durante a fase | Congelar `app_user`, `server_group` e enums antes de F2 |

---

## 5. Fase 2 — SSH e cadastro de servidores

**Objetivo:** criar o módulo SSH isolado e permitir cadastrar/testar servidores reais.

### Tarefas

| ID | Tarefa | Prioridade | Complexidade |
| --- | --- | --- | --- |
| F2.1 | Criar `SshModule` com `ssh2` e `hostVerifier` | P0 | A |
| F2.2 | Definir whitelist de comandos em arquivo de configuração | P0 | M |
| F2.3 | Implementar `CommandResult` com stdout, stderr, exitCode e timings | P0 | B |
| F2.4 | Implementar timeouts de conexão e comando | P0 | M |
| F2.5 | Criar `ServersModule`: CRUD, grupos e desativação lógica | P0 | M |
| F2.6 | Implementar `POST /servers/{id}/test-connection` | P0 | M |
| F2.7 | Registrar eventos de auditoria em criação, edição e teste | P1 | M |
| F2.8 | Criar scripts `lsm-*` e exemplo de sudoers restrito em `deploy/scripts/` | P0 | M |
| F2.9 | Teste unitário de bloqueio de comando fora da whitelist | P0 | M |
| F2.10 | Teste real com um Ubuntu gerenciado pela VPN | P0 | M |

### DoD da fase

- Fingerprint incorreto **rejeita** a conexão.
- Nenhuma string do usuário é concatenada em comando remoto.
- Usuário `servermanager` conecta sem senha e sem root.
- `DELETE /servers/{id}` desativa; não apaga histórico.

### Riscos

| Risco | Mitigação |
| --- | --- |
| Fingerprint mudando por reinstall do host | Exibir validação explícita no frontend antes de aceitar novo fingerprint |
| Sudoers amplo demais | Revisar scripts com argumentos fixos; proibir `apt-get` direto |

---

## 6. Fase 3 — Jobs e monitoramento

**Objetivo:** transformar verificações em jobs persistentes e gerar histórico de snapshots.

### Tarefas

| ID | Tarefa | Prioridade | Complexidade |
| --- | --- | --- | --- |
| F3.1 | Implementar tabela de jobs/estados e transições no Prisma | P0 | M |
| F3.2 | Implementar worker com `FOR UPDATE SKIP LOCKED` | P0 | A |
| F3.3 | Implementar `pg_try_advisory_lock` por servidor | P0 | M |
| F3.4 | Limitar concorrência a 5 conexões SSH simultâneas | P0 | M |
| F3.5 | Implementar retry para falhas transitórias | P0 | M |
| F3.6 | Criar `SchedulerModule` com frequências da especificação | P0 | M |
| F3.7 | Implementar parsers: `os-release`, `lscpu`, `free`, `loadavg`, `df`, `uptime` | P0 | A |
| F3.8 | Persistir `server_check`, `server_metrics` e `filesystem_snapshot` | P0 | M |
| F3.9 | Atualizar `status`, `last_seen_at` e `last_check_at` | P0 | B |
| F3.10 | Implementar endpoint `/dashboard` com últimas verificações | P1 | M |
| F3.11 | Teste de concorrência com 20 servidores simulados | P1 | A |

### DoD da fase

- Nenhum job é processado duas vezes.
- No máximo 5 sessões SSH simultâneas são observadas nos logs.
- Cada verificação gera uma nova linha de snapshot; histórico não é sobrescrito.
- Falha transitória gera nova tentativa até o limite configurado.

### Riscos

| Risco | Mitigação |
| --- | --- |
| Worker travado em `RUNNING` | Implementar reconciliação periódica de jobs órfãos |
| Picos de conexão | Respeitar `WORKER_CONCURRENCY` no pool, não apenas no agendador |

---

## 7. Fase 4 — Dashboard React (MVP)

**Objetivo:** entregar a primeira versão visual utilizável pelo operador.

### Tarefas

| ID | Tarefa | Prioridade | Complexidade |
| --- | --- | --- | --- |
| F4.1 | Inicializar Vite + React + TypeScript | P0 | B |
| F4.2 | Configurar Tailwind e shadcn/ui | P0 | M |
| F4.3 | Criar `QueryClientProvider` e client HTTP em `lib/api.ts` | P0 | M |
| F4.4 | Criar router e layout com navegação lateral | P0 | M |
| F4.5 | Implementar tela de login e recuperação de sessão via `/auth/me` | P0 | M |
| F4.6 | Implementar Dashboard com cards de status e alertas | P0 | M |
| F4.7 | Implementar listagem e cadastro/edição de servidores | P0 | M |
| F4.8 | Implementar detalhes do servidor com métricas e discos | P0 | M |
| F4.9 | Implementar componente genérico de acompanhamento de job com polling | P0 | M |
| F4.10 | Esconder ações não permitidas pelo papel do usuário | P1 | B |
| F4.11 | Testes de componentes com Testing Library | P1 | M |

### DoD da fase

- É possível cadastrar um servidor, testar SSH e ver métricas no dashboard sem recarregar a página.
- O polling para automaticamente quando o job chega a `SUCCESS`, `FAILED` ou `CANCELLED`.
- Usuário `VIEWER` não vê botões de mutação.

### Riscos

| Risco | Mitigação |
| --- | --- |
| Polling excessivo | Usar `refetchInterval` condicional e desabilitar em aba oculta |
| Tipos divergentes entre API e frontend | Gerar tipos a partir do Prisma/DTOs ou manter contratos em `shared/` |

---

## 8. Fase 5 — Atualizações APT

**Objetivo:** identificar pacotes pendentes e atualizações de segurança sem instalar nada automaticamente.

### Tarefas

| ID | Tarefa | Prioridade | Complexidade |
| --- | --- | --- | --- |
| F5.1 | Criar script `lsm-apt-refresh` com validação e log local | P0 | M |
| F5.2 | Implementar operação `APT_REFRESH` no módulo `updates` | P0 | M |
| F5.3 | Implementar parser de `apt list --upgradable` | P0 | A |
| F5.4 | Classificar `security_update` pela origem `*-security` | P0 | M |
| F5.5 | Persistir `package_update` por verificação | P0 | M |
| F5.6 | Implementar detecção de reboot pendente | P0 | B |
| F5.7 | Implementar endpoints `/apt-refresh`, `/updates` e `GET /updates` | P0 | M |
| F5.8 | Criar tela "Atualizações" com filtro de segurança | P0 | M |
| F5.9 | Testes de parser com saídas reais de Ubuntu 22.04/24.04 | P1 | M |

### DoD da fase

- `apt-refresh` atualiza índices, mas não instala pacotes.
- Cada consulta gera um novo inventário; o dashboard mostra apenas o último concluído.
- Pacotes de repositórios `*-security` aparecem marcados como segurança.
- Um servidor com `/var/run/reboot-required` é sinalizado corretamente.

### Riscos

| Risco | Mitigação |
| --- | --- |
| `apt list` com idioma/localização diferente | Fixar `LC_ALL=C` na execução remota |
| Falso positivo de segurança | Não usar heurística por nome; usar apenas origem do repositório |

---

## 9. Fase 6 — Manutenção, auditoria e alertas

**Objetivo:** permitir operações críticas com aprovação, rastreabilidade e limites de alerta.

### Tarefas

| ID | Tarefa | Prioridade | Complexidade |
| --- | --- | --- | --- |
| F6.1 | Implementar fluxo de aprovação para `UPGRADE` e `REBOOT` | P0 | M |
| F6.2 | Bloquear operações conflitantes no mesmo servidor | P0 | M |
| F6.3 | Proibir cancelamento de job já em `RUNNING` | P0 | B |
| F6.4 | Criar script `lsm-upgrade --confirmed` e `lsm-reboot --confirmed` | P0 | M |
| F6.5 | Registrar `job_execution` com tentativas, stdout, stderr e exitCode | P0 | M |
| F6.6 | Implementar tela "Manutenção" com modal de confirmação | P0 | M |
| F6.7 | Implementar tela "Histórico" com filtros por servidor/job/status | P1 | M |
| F6.8 | Implementar tela "Auditoria" com filtros por usuário/ação/período | P1 | M |
| F6.9 | Implementar limites de alerta de disco e indisponibilidade | P1 | M |
| F6.10 | Implementar job de retenção de snapshots e auditoria | P1 | B |
| F6.11 | Testes de conflito de operações no mesmo servidor | P0 | A |

### DoD da fase

- `OPERATOR` solicita, `ADMIN` aprova; sem aprovação o job não sai de `PENDING`.
- Tentar upgrade em servidor com outro job ativo é rejeitado.
- Nenhuma ação crítica acontece sem `audit_event`.
- Histórico mostra todas as tentativas, incluindo falhas.

### Riscos

| Risco | Mitigação |
| --- | --- |
| Upgrade interrompido deixa APT inconsistente | Cancelamento permitido somente em `PENDING`; `RUNNING` é terminal para controle do usuário |
| Auditoria incompleta | Interceptar mutações no nível do serviço, não apenas no controller |

---

## 10. Fase 7 — Hardening e deploy

**Objetivo:** levar a aplicação para produção dentro da VPN com segurança e operabilidade.

### Tarefas

| ID | Tarefa | Prioridade | Complexidade |
| --- | --- | --- | --- |
| F7.1 | Configurar Nginx para servir `dist/` e proxy `/api/v1` | P0 | M |
| F7.2 | Configurar TLS e bind somente no IP da VPN | P0 | M |
| F7.3 | Criar script de firewall liberando HTTPS apenas na VPN | P0 | M |
| F7.4 | Ajustar Docker Compose de produção com secrets e volumes | P0 | M |
| F7.5 | Rodar containers com usuário não-root e filesystem somente leitura quando possível | P1 | M |
| F7.6 | Configurar backup e restore do PostgreSQL | P0 | M |
| F7.7 | Executar teste de carga leve com 20 servidores simulados | P1 | M |
| F7.8 | Revisar logs, healthchecks e alertas operacionais | P1 | B |
| F7.9 | Escrever runbook de instalação e recuperação | P1 | B |
| F7.10 | Revisão final de segurança: portas, segredos, sudoers e auditoria | P0 | A |

### DoD da fase

- Varredura externa não encontra portas 80/443 fora da VPN.
- PostgreSQL não é acessível de fora do Docker.
- Restore de backup functional em ambiente limpo.
- Todos os testes, lint e builds passam no CI.

---

## 11. Matriz de dependências

| Fase | Depende de | Bloqueia |
| --- | --- | --- |
| F0 | — | Todas |
| F1 | F0 | F2, F3, F4 |
| F2 | F1 | F3, F5, F6 |
| F3 | F2 | F4, F5, F6 |
| F4 | F1, F3 | F5, F6 |
| F5 | F2, F3 | F6 |
| F6 | F3, F5 | F7 |
| F7 | F4, F5, F6 | — |

---

## 12. Checklist global de pronto

Antes de considerar cada fase encerrada, verificar:

- [ ] Código revisado e sem segredos versionados.
- [ ] `npm run lint` e `npm run typecheck` sem erros.
- [ ] Testes unitários e de integração passando.
- [ ] Migrations aplicáveis do zero.
- [ ] Logs com `requestId` e nível adequado.
- [ ] Eventos de auditoria registrados para ações relevantes.
- [ ] Documentação atualizada.
- [ ] Critérios de aceite da fase validados com evidência (log, print ou teste).

---

## 13. Registro de riscos consolidado

| Risco | Impacto | Probabilidade | Mitigação |
| --- | --- | --- | --- |
| Fingerprint rejeitado após reinstalação do host | Médio | Média | Fluxo explícito de re-aceite no frontend com auditoria |
| Job preso em `RUNNING` | Alto | Média | Reconciliação periódica e timestamp de `heartbeat` |
| Concorrência estourando 5 conexões | Médio | Baixa | Pool compartilhado com semáforo, não apenas no cron |
| Parsers quebrando com versão diferente do Ubuntu | Alto | Média | Fixtures reais e `LC_ALL=C` |
| Sudoers permissivo demais | Alto | Baixa | Revisão obrigatória antes de F5 e F7 |
| Perda de histórico por limpeza agressiva | Médio | Baixa | Retenção configurável e exclusão restrita a snapshots antigos |

---

## 14. Próximos passos imediatos

1. **Criar F0.1 a F0.4**: estrutura do repositório, scripts, Postgres de desenvolvimento e `.env.example`.
2. **Declarar F1.3 como primeiro bloqueio técnico**: fechar o `schema.prisma` inicial antes de sair da Fase 1.
3. **Preparar um Ubuntu de teste na VPN** com usuário `servermanager` e chave pública provisionada para a Fase 2.
