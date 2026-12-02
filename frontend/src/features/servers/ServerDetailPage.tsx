import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { JobStatusBadge, ServerStatusBadge } from '@/components/StatusBadge';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, Spinner } from '@/components/ui/Feedback';
import { PageHeader } from '@/components/ui/PageHeader';
import { api, ApiError } from '@/lib/api';
import {
  formatBytes,
  formatDateTime,
  formatPercent,
  formatRelative,
  formatUptime,
  memoryUsage,
} from '@/lib/format';
import type { DiskSnapshot, Job, MetricSnapshot } from '@/lib/types';
import { useAuth } from '@/features/auth/useAuth';
import { jobTypeLabels } from '@/features/jobs/jobLabels';
import { useJobPolling } from '@/features/jobs/useJobPolling';

type JobAction = 'metrics-snapshot' | 'disk-snapshot' | 'apt-refresh' | 'apt-upgrade' | 'reboot';

const TERMINAL_STATUSES = ['COMPLETED', 'FAILED', 'CANCELLED'];
const METRICS_PAGE_SIZE = 10;

function latestDisks(disks: DiskSnapshot[]): DiskSnapshot[] {
  const seen = new Set<string>();

  return disks.filter((disk) => {
    if (seen.has(disk.mountpoint)) {
      return false;
    }

    seen.add(disk.mountpoint);

    return true;
  });
}

function MetricCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-slate-900">{value}</p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </Card>
  );
}

export function ServerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canOperate = user?.role === 'ADMIN' || user?.role === 'OPERATOR';
  const canReboot = canOperate;

  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    variant: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [metricsPage, setMetricsPage] = useState(1);
  const [updatesPage, setUpdatesPage] = useState(1);
  const [securityOnly, setSecurityOnly] = useState(false);

  const server = useQuery({
    queryKey: ['server', id],
    queryFn: () => api.servers.get(id as string),
    enabled: Boolean(id),
    refetchInterval: 30_000,
  });

  const metrics = useQuery({
    queryKey: ['server', id, 'metrics', { page: metricsPage }],
    queryFn: () =>
      api.jobs.metrics(id as string, { page: metricsPage, pageSize: METRICS_PAGE_SIZE }),
    enabled: Boolean(id),
  });

  const disks = useQuery({
    queryKey: ['server', id, 'disks'],
    queryFn: () => api.jobs.disks(id as string, { pageSize: 50 }),
    enabled: Boolean(id),
  });

  const jobs = useQuery({
    queryKey: ['server', id, 'jobs'],
    queryFn: () => api.jobs.list({ serverId: id, pageSize: 10 }),
    enabled: Boolean(id),
  });

  const updates = useQuery({
    queryKey: ['server', id, 'updates', { page: updatesPage, securityOnly }],
    queryFn: () =>
      api.servers.updates(id as string, {
        page: updatesPage,
        pageSize: 20,
        securityOnly,
      }),
    enabled: Boolean(id),
  });

  const trackedJob = useJobPolling(activeJobId);

  useEffect(() => {
    if (!trackedJob.data || !TERMINAL_STATUSES.includes(trackedJob.data.status)) {
      return;
    }

    void queryClient.invalidateQueries({ queryKey: ['server', id] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['jobs'] });
  }, [trackedJob.data, id, queryClient]);

  const testConnection = useMutation({
    mutationFn: () => api.servers.testConnection(id as string),
    onSuccess: (result) => {
      setNotice({
        variant: 'success',
        message: `Conexão validada com ${result.hostname} em ${result.latencyMs} ms.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['server', id] });
    },
    onError: (error) => {
      setNotice({
        variant: 'error',
        message: error instanceof ApiError ? error.message : 'Falha ao testar a conexão.',
      });
    },
  });

  const createJob = useMutation({
    mutationFn: (action: JobAction) => api.servers.createJob(id as string, action),
    onSuccess: (job: Job) => {
      if (job.requiresApproval && !job.approvedAt) {
        setNotice({
          variant: 'info',
          message:
            'Solicitação registrada. Um administrador precisa aprovar o job em “Jobs” antes da execução.',
        });
        setActiveJobId(null);
        void queryClient.invalidateQueries({ queryKey: ['server', id, 'jobs'] });
        void queryClient.invalidateQueries({ queryKey: ['jobs'] });
        return;
      }

      setActiveJobId(job.id);
      setNotice(null);
      void queryClient.invalidateQueries({ queryKey: ['server', id, 'jobs'] });
    },
    onError: (error) => {
      setNotice({
        variant: 'error',
        message: error instanceof ApiError ? error.message : 'Falha ao criar o job.',
      });
    },
  });

  if (server.isLoading) {
    return <Spinner label="Carregando servidor..." />;
  }

  if (server.isError || !server.data) {
    return (
      <div className="space-y-4">
        <Alert variant="error">Servidor não encontrado ou falha ao carregar.</Alert>
        <Link to="/servers" className="text-sm font-medium text-cyan-700 hover:underline">
          Voltar para servidores
        </Link>
      </div>
    );
  }

  const data = server.data;
  const latestMetric: MetricSnapshot | undefined = metrics.data?.items[0];
  const latestDiskRows = latestDisks(disks.data?.items ?? []);
  const memoryPercent = latestMetric ? memoryUsage(latestMetric) : null;

  return (
    <div className="space-y-5">
      <div>
        <Link to="/servers" className="text-xs font-medium text-cyan-700 hover:underline">
          ← Servidores
        </Link>
      </div>

      <PageHeader
        title={data.name}
        description={`${data.address}:${data.sshPort} · ${data.sshUsername} · ${
          data.group?.name ?? 'sem grupo'
        }`}
        actions={
          canOperate ? (
            <>
              <Button
                variant="secondary"
                loading={testConnection.isPending}
                onClick={() => testConnection.mutate()}
              >
                Testar conexão
              </Button>
              <Button
                loading={createJob.isPending && createJob.variables === 'metrics-snapshot'}
                onClick={() => createJob.mutate('metrics-snapshot')}
              >
                Coletar métricas
              </Button>
            </>
          ) : null
        }
      />

      {notice ? <Alert variant={notice.variant}>{notice.message}</Alert> : null}

      {data.rebootRequired ? (
        <Alert variant="warning" title="Reinicialização pendente">
          O servidor possui <code className="font-mono">/var/run/reboot-required</code>. Agende a
          reinicialização após concluir as atualizações.
        </Alert>
      ) : null}

      {activeJobId && trackedJob.data ? (
        <Alert
          variant={
            trackedJob.data.status === 'COMPLETED'
              ? 'success'
              : trackedJob.data.status === 'FAILED'
                ? 'error'
                : 'info'
          }
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-medium">
                {jobTypeLabels[trackedJob.data.type]} ·{' '}
                <JobStatusBadge status={trackedJob.data.status} />
              </p>
              {trackedJob.data.error ? (
                <p className="mt-1 font-mono text-xs">{trackedJob.data.error}</p>
              ) : null}
              {trackedJob.data.status === 'PENDING' || trackedJob.data.status === 'RUNNING' ? (
                <p className="mt-1 text-xs">O worker atualiza o status automaticamente.</p>
              ) : null}
            </div>
            <button
              type="button"
              className="text-xs font-medium underline"
              onClick={() => setActiveJobId(null)}
            >
              fechar
            </button>
          </div>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <p className="text-sm text-slate-500">Status</p>
          <div className="mt-2">
            <ServerStatusBadge status={data.status} />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Verificado {formatRelative(data.lastCheckAt)}
          </p>
        </Card>
        <MetricCard
          label="Carga do processador"
          value={latestMetric?.cpuLoad1 != null ? latestMetric.cpuLoad1.toFixed(2) : '—'}
          hint={
            latestMetric
              ? `${latestMetric.cpuCores ? `${latestMetric.cpuCores} núcleos · ` : ''}5 min ${
                  latestMetric.cpuLoad5?.toFixed(2) ?? '—'
                } · 15 min ${latestMetric.cpuLoad15?.toFixed(2) ?? '—'}`
              : 'sem coleta'
          }
        />
        <MetricCard
          label="Memória em uso"
          value={formatPercent(memoryPercent)}
          hint={
            latestMetric
              ? `${formatBytes(latestMetric.memoryAvailable)} disponíveis de ${formatBytes(
                  latestMetric.memoryTotal,
                )}`
              : 'sem coleta'
          }
        />
        <MetricCard
          label="Uptime"
          value={formatUptime(latestMetric?.uptimeSeconds)}
          hint={latestMetric ? `Coletado ${formatDateTime(latestMetric.createdAt)}` : 'sem coleta'}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Últimas métricas</h2>
            <span className="text-xs text-slate-500">
              {metrics.data?.total ?? 0} coletas
              {metrics.data && metrics.data.total > metrics.data.pageSize
                ? ` · página ${metrics.data.page} de ${Math.ceil(
                    metrics.data.total / metrics.data.pageSize,
                  )}`
                : ''}
            </span>
          </div>

          {metrics.isLoading ? <Spinner /> : null}
          {metrics.data && metrics.data.items.length === 0 ? (
            <div className="mt-3">
              <EmptyState
                title="Nenhuma métrica coletada"
                description={
                  canOperate
                    ? 'Use "Coletar métricas" para enfileirar uma coleta via SSH.'
                    : 'Aguardando a primeira coleta automática.'
                }
              />
            </div>
          ) : null}
          {metrics.data && metrics.data.items.length > 0 ? (
            <>
              <div className="mt-3 overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Data</th>
                      <th className="py-2 pr-4 font-medium">Carga 1/5/15</th>
                      <th className="py-2 pr-4 font-medium">Memória</th>
                      <th className="py-2 font-medium">Uptime</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {metrics.data.items.map((metric) => (
                      <tr key={metric.id}>
                        <td className="py-2 pr-4 text-slate-600">
                          {formatDateTime(metric.createdAt)}
                        </td>
                        <td className="py-2 pr-4 text-slate-700">
                          {metric.cpuLoad1?.toFixed(2) ?? '—'} /{' '}
                          {metric.cpuLoad5?.toFixed(2) ?? '—'} /{' '}
                          {metric.cpuLoad15?.toFixed(2) ?? '—'}
                        </td>
                        <td className="py-2 pr-4 text-slate-700">
                          {formatPercent(memoryUsage(metric))}
                        </td>
                        <td className="py-2 text-slate-700">
                          {formatUptime(metric.uptimeSeconds)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {metrics.data.total > metrics.data.pageSize ? (
                <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                  <span>
                    Página {metrics.data.page} de{' '}
                    {Math.ceil(metrics.data.total / metrics.data.pageSize)}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={metricsPage <= 1}
                      onClick={() => setMetricsPage((current) => current - 1)}
                    >
                      Anterior
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={
                        metricsPage >= Math.ceil(metrics.data.total / metrics.data.pageSize)
                      }
                      onClick={() => setMetricsPage((current) => current + 1)}
                    >
                      Próxima
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          ) : null}
        </Card>

        <Card>
          <h2 className="text-sm font-semibold text-slate-900">Detalhes</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Hostname</dt>
              <dd className="text-right text-slate-800">{data.hostname ?? '—'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Identidade</dt>
              <dd className="text-right text-slate-800">{data.identity?.name ?? '—'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Distribuição</dt>
              <dd className="text-right text-slate-800">
                {data.distribution
                  ? `${data.distribution} ${data.distributionVersion ?? ''}`.trim()
                  : '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Kernel</dt>
              <dd className="text-right text-slate-800">{data.kernelVersion ?? '—'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Habilitado</dt>
              <dd className="text-right text-slate-800">{data.enabled ? 'sim' : 'não'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Cadastrado</dt>
              <dd className="text-right text-slate-800">{formatDateTime(data.createdAt)}</dd>
            </div>
          </dl>

          {canOperate ? (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                loading={createJob.isPending && createJob.variables === 'disk-snapshot'}
                onClick={() => createJob.mutate('disk-snapshot')}
              >
                Coletar discos
              </Button>
              {canReboot ? (
                <Button
                  size="sm"
                  variant="danger"
                  loading={createJob.isPending && createJob.variables === 'reboot'}
                  onClick={() => {
                    const message =
                      user?.role === 'ADMIN'
                        ? `Reiniciar ${data.name}?`
                        : `Solicitar reinício de ${data.name}? A execução dependerá de aprovação de um ADMIN.`;

                    if (window.confirm(message)) {
                      createJob.mutate('reboot');
                    }
                  }}
                >
                  {user?.role === 'ADMIN' ? 'Reiniciar' : 'Solicitar reinício'}
                </Button>
              ) : null}
            </div>
          ) : null}
        </Card>
      </div>

      <Card>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Discos</h2>
          <span className="text-xs text-slate-500">
            {latestDiskRows.length ? `${latestDiskRows.length} ponto(s) de montagem` : 'sem coleta'}
          </span>
        </div>

        {latestDiskRows.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            Nenhum snapshot de disco disponível. Use "Coletar discos" para enfileirar.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-2 pr-4 font-medium">Mountpoint</th>
                  <th className="py-2 pr-4 font-medium">Filesystem</th>
                  <th className="py-2 pr-4 font-medium">Tamanho</th>
                  <th className="py-2 pr-4 font-medium">Usado</th>
                  <th className="py-2 pr-4 font-medium">Livre</th>
                  <th className="py-2 font-medium">Uso</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {latestDiskRows.map((disk) => (
                  <tr key={disk.id}>
                    <td className="py-2 pr-4 font-mono text-xs text-slate-700">
                      {disk.mountpoint}
                    </td>
                    <td className="py-2 pr-4 font-mono text-xs text-slate-600">
                      {disk.filesystem}
                    </td>
                    <td className="py-2 pr-4 text-slate-700">{formatBytes(disk.size)}</td>
                    <td className="py-2 pr-4 text-slate-700">{formatBytes(disk.used)}</td>
                    <td className="py-2 pr-4 text-slate-700">{formatBytes(disk.available)}</td>
                    <td className="py-2">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={
                              (disk.usePercent ?? 0) >= 90
                                ? 'h-full bg-rose-500'
                                : (disk.usePercent ?? 0) >= 75
                                  ? 'h-full bg-amber-500'
                                  : 'h-full bg-emerald-500'
                            }
                            style={{ width: `${Math.min(disk.usePercent ?? 0, 100)}%` }}
                          />
                        </div>
                        <span className="text-xs text-slate-600">
                          {formatPercent(disk.usePercent)}
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Atualizações APT</h2>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={securityOnly}
                onChange={(event) => {
                  setSecurityOnly(event.target.checked);
                  setUpdatesPage(1);
                }}
                className="h-4 w-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
              />
              Somente segurança
            </label>
            {canOperate ? (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={createJob.isPending && createJob.variables === 'apt-refresh'}
                  onClick={() => createJob.mutate('apt-refresh')}
                >
                  Atualizar índices
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={createJob.isPending && createJob.variables === 'apt-upgrade'}
                  onClick={() => {
                    const message =
                      user?.role === 'ADMIN'
                        ? `Atualizar todos os pacotes de ${data.name}?`
                        : `Solicitar atualização de pacotes de ${data.name}? A execução dependerá de aprovação de um ADMIN.`;

                    if (window.confirm(message)) {
                      createJob.mutate('apt-upgrade');
                    }
                  }}
                >
                  Atualizar pacotes
                </Button>
              </>
            ) : null}
          </div>
        </div>

        {updates.isLoading ? (
          <div className="mt-3">
            <Spinner />
          </div>
        ) : null}
        {updates.isError ? (
          <p className="mt-3 text-sm text-rose-600">Falha ao carregar o inventário APT.</p>
        ) : null}

        {updates.data?.inventory ? (
          <>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-slate-600">
              <span>{updates.data.inventory.packageCount} pacote(s)</span>
              <span
                className={
                  updates.data.inventory.securityCount > 0
                    ? 'font-medium text-rose-600'
                    : 'text-emerald-600'
                }
              >
                {updates.data.inventory.securityCount} de segurança
              </span>
              <span>Coletado {formatDateTime(updates.data.inventory.collectedAt)}</span>
              {updates.data.inventory.rebootRequired ? (
                <Badge tone="amber">Reboot pendente</Badge>
              ) : null}
            </div>

            {updates.data.items.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                {securityOnly ? 'Nenhuma atualização de segurança.' : 'Nenhum pacote pendente.'}
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Pacote</th>
                      <th className="py-2 pr-4 font-medium">Versões</th>
                      <th className="py-2 pr-4 font-medium">Origem</th>
                      <th className="py-2 font-medium">Segurança</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {updates.data.items.map((pkg) => (
                      <tr key={pkg.id}>
                        <td className="py-2 pr-4 font-mono text-xs text-slate-800">
                          {pkg.packageName}
                        </td>
                        <td className="py-2 pr-4 font-mono text-xs text-slate-600">
                          {pkg.currentVersion ?? '—'} → {pkg.candidateVersion ?? '—'}
                        </td>
                        <td className="py-2 pr-4 text-xs text-slate-600">{pkg.origin ?? '—'}</td>
                        <td className="py-2">
                          {pkg.isSecurity ? (
                            <Badge tone="rose">segurança</Badge>
                          ) : (
                            <span className="text-xs text-slate-500">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {updates.data.total > updates.data.pageSize ? (
              <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                <span>
                  Página {updates.data.page} de{' '}
                  {Math.ceil(updates.data.total / updates.data.pageSize)}
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={updatesPage <= 1}
                    onClick={() => setUpdatesPage((current) => current - 1)}
                  >
                    Anterior
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={updatesPage >= Math.ceil(updates.data.total / updates.data.pageSize)}
                    onClick={() => setUpdatesPage((current) => current + 1)}
                  >
                    Próxima
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        ) : !updates.isLoading ? (
          <p className="mt-3 text-sm text-slate-500">
            Nenhum inventário APT. Use “Atualizar índices” para coletar.
          </p>
        ) : null}
      </Card>

      <Card>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Jobs do servidor</h2>
          <Link
            to={`/jobs?serverId=${data.id}`}
            className="text-xs font-medium text-cyan-700 hover:underline"
          >
            Ver todos
          </Link>
        </div>

        {jobs.data && jobs.data.items.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">Nenhum job executado para este servidor.</p>
        ) : null}

        {jobs.data && jobs.data.items.length > 0 ? (
          <ul className="mt-3 divide-y divide-slate-100">
            {jobs.data.items.map((job) => (
              <li key={job.id}>
                <Link
                  to={`/jobs/${job.id}`}
                  className="flex items-center justify-between gap-3 py-2.5 hover:bg-slate-50"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-800">{jobTypeLabels[job.type]}</p>
                    <p className="text-xs text-slate-500">{formatDateTime(job.createdAt)}</p>
                  </div>
                  <JobStatusBadge status={job.status} />
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>
    </div>
  );
}
