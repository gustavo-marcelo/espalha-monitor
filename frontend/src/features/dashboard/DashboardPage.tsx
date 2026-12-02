import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { JobStatusBadge, ServerStatusBadge } from '@/components/StatusBadge';
import { Alert } from '@/components/ui/Alert';
import { Card } from '@/components/ui/Card';
import { EmptyState, Spinner } from '@/components/ui/Feedback';
import { PageHeader } from '@/components/ui/PageHeader';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { ServerStatus } from '@/lib/types';

const statusOrder: ServerStatus[] = ['ONLINE', 'DEGRADED', 'OFFLINE', 'MAINTENANCE', 'UNKNOWN'];

const barColors: Record<ServerStatus, string> = {
  ONLINE: 'bg-emerald-500',
  DEGRADED: 'bg-amber-500',
  OFFLINE: 'bg-rose-500',
  MAINTENANCE: 'bg-sky-500',
  UNKNOWN: 'bg-slate-400',
};

export function DashboardPage() {
  const dashboard = useQuery({
    queryKey: ['dashboard'],
    queryFn: api.dashboard,
    refetchInterval: 30_000,
  });

  const recentJobs = useQuery({
    queryKey: ['jobs', 'recent'],
    queryFn: () => api.jobs.list({ pageSize: 6 }),
    refetchInterval: 15_000,
  });

  if (dashboard.isLoading) {
    return <Spinner label="Carregando indicadores..." />;
  }

  if (dashboard.isError || !dashboard.data) {
    return <Alert variant="error">Não foi possível carregar o dashboard.</Alert>;
  }

  const { servers, jobs, updates, alerts } = dashboard.data;
  const total = Math.max(servers.total, 1);
  const attention = servers.byStatus.OFFLINE + servers.byStatus.DEGRADED;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Visão consolidada dos servidores monitorados e da fila de jobs."
        actions={
          <Link
            to="/servers"
            className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-500"
          >
            Gerenciar servidores
          </Link>
        }
      />

      {servers.total === 0 ? (
        <Alert variant="info" title="Nenhum servidor cadastrado">
          Cadastre uma identidade SSH e um servidor em{' '}
          <Link to="/settings" className="font-semibold underline">
            Configurações
          </Link>{' '}
          para começar o monitoramento.
        </Alert>
      ) : null}

      {alerts.diskUsage > 0 ? (
        <Alert variant="warning" title="Uso de disco acima do limite">
          {alerts.diskUsage} servidor(es) com algum ponto de montagem em {alerts.diskAlertPercent}%
          ou mais.{' '}
          <Link to="/servers" className="font-semibold underline">
            Ver servidores
          </Link>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Card>
          <p className="text-sm text-slate-500">Servidores</p>
          <p className="mt-2 text-3xl font-semibold text-slate-900">{servers.total}</p>
          <p className="mt-1 text-xs text-slate-500">{servers.enabled} habilitados</p>
        </Card>
        <Card>
          <p className="text-sm text-slate-500">Online</p>
          <p className="mt-2 text-3xl font-semibold text-emerald-600">{servers.byStatus.ONLINE}</p>
          <p className="mt-1 text-xs text-slate-500">de {servers.total} servidores</p>
        </Card>
        <Card>
          <p className="text-sm text-slate-500">Requer atenção</p>
          <p className="mt-2 text-3xl font-semibold text-rose-600">{attention}</p>
          <p className="mt-1 text-xs text-slate-500">
            {servers.byStatus.OFFLINE} offline, {servers.byStatus.DEGRADED} degradados
          </p>
        </Card>
        <Card>
          <p className="text-sm text-slate-500">Atualizações de segurança</p>
          <p className="mt-2 text-3xl font-semibold text-amber-600">{updates.securityUpdates}</p>
          <p className="mt-1 text-xs text-slate-500">
            {updates.totalPackages} pacotes · {updates.rebootRequired} reboot(s) pendente(s)
          </p>
          <Link
            to="/updates"
            className="mt-2 inline-block text-xs font-medium text-cyan-700 hover:underline"
          >
            Ver atualizações
          </Link>
        </Card>
        <Card>
          <p className="text-sm text-slate-500">Jobs</p>
          <p className="mt-2 text-3xl font-semibold text-slate-900">
            {jobs.pending + jobs.running}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {jobs.pending} pendentes, {jobs.running} em execução, {jobs.failed24h} falhas em 24h
          </p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h3 className="text-sm font-semibold text-slate-900">Distribuição por status</h3>
          <div className="mt-4 space-y-3">
            {statusOrder.map((status) => {
              const count = servers.byStatus[status] ?? 0;
              const width = Math.round((count / total) * 100);

              return (
                <div key={status}>
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span className="flex items-center gap-2">
                      <ServerStatusBadge status={status} />
                    </span>
                    <span className="font-medium text-slate-800">{count}</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${barColors[status]}`}
                      style={{ width: `${width}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Jobs recentes</h3>
            <Link to="/jobs" className="text-xs font-medium text-cyan-700 hover:underline">
              Ver todos
            </Link>
          </div>

          <div className="mt-3">
            {recentJobs.isLoading ? <Spinner /> : null}
            {recentJobs.isError ? (
              <p className="text-sm text-rose-600">Falha ao carregar jobs.</p>
            ) : null}
            {recentJobs.data && recentJobs.data.items.length === 0 ? (
              <EmptyState title="Nenhum job executado" description="Os jobs aparecem aqui." />
            ) : null}
            {recentJobs.data && recentJobs.data.items.length > 0 ? (
              <ul className="divide-y divide-slate-100">
                {recentJobs.data.items.map((job) => (
                  <li key={job.id}>
                    <Link
                      to={`/jobs/${job.id}`}
                      className="flex items-center justify-between gap-3 py-2.5 hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-800">
                          {job.server?.name ?? job.serverId}
                        </p>
                        <p className="text-xs text-slate-500">
                          {job.type} · {formatDateTime(job.createdAt)}
                        </p>
                      </div>
                      <JobStatusBadge status={job.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </Card>
      </div>
    </div>
  );
}
