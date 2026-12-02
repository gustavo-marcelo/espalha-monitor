import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { JobStatusBadge } from '@/components/StatusBadge';
import { Alert } from '@/components/ui/Alert';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Feedback';
import { PageHeader } from '@/components/ui/PageHeader';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { jobTypeLabels } from './jobLabels';

const ACTIVE_STATUSES = ['PENDING', 'RUNNING'];

export function JobDetailPage() {
  const { id } = useParams<{ id: string }>();

  const job = useQuery({
    queryKey: ['job', id],
    queryFn: () => api.jobs.get(id as string),
    enabled: Boolean(id),
    refetchInterval: (query) => {
      const status = query.state.data?.status;

      return status && ACTIVE_STATUSES.includes(status) ? 2_000 : false;
    },
  });

  if (job.isLoading) {
    return <Spinner label="Carregando job..." />;
  }

  if (job.isError || !job.data) {
    return (
      <div className="space-y-4">
        <Alert variant="error">Job não encontrado.</Alert>
        <Link to="/jobs" className="text-sm font-medium text-cyan-700 hover:underline">
          Voltar para jobs
        </Link>
      </div>
    );
  }

  const data = job.data;

  return (
    <div className="space-y-5">
      <div>
        <Link to="/jobs" className="text-xs font-medium text-cyan-700 hover:underline">
          ← Jobs
        </Link>
      </div>

      <PageHeader
        title={jobTypeLabels[data.type]}
        description={`Job ${data.id}`}
        actions={<JobStatusBadge status={data.status} />}
      />

      {data.error ? (
        <Alert variant="error" title="Erro do job">
          <p className="font-mono text-xs">{data.error}</p>
        </Alert>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <p className="text-sm text-slate-500">Servidor</p>
          {data.server ? (
            <Link
              to={`/servers/${data.server.id}`}
              className="mt-1 inline-block text-base font-semibold text-cyan-700 hover:underline"
            >
              {data.server.name}
            </Link>
          ) : (
            <p className="mt-1 text-base font-semibold text-slate-900">{data.serverId}</p>
          )}
          <p className="mt-1 text-xs text-slate-500">
            {data.server ? `${data.server.address}:${data.server.sshPort}` : ''}
          </p>
        </Card>
        <Card>
          <p className="text-sm text-slate-500">Criado em</p>
          <p className="mt-1 text-base font-semibold text-slate-900">
            {formatDateTime(data.createdAt)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Início {formatDateTime(data.startedAt)} · Fim {formatDateTime(data.finishedAt)}
          </p>
        </Card>
        <Card>
          <p className="text-sm text-slate-500">Execuções</p>
          <p className="mt-1 text-base font-semibold text-slate-900">
            {data.executions?.length ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Histórico persistido no banco</p>
        </Card>
      </div>

      <Card>
        <h2 className="text-sm font-semibold text-slate-900">Logs de execução</h2>

        {!data.executions?.length ? (
          <p className="mt-3 text-sm text-slate-500">Nenhuma execução registrada.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {data.executions.map((execution) => (
              <div key={execution.id} className="rounded-lg border border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  <span>Início {formatDateTime(execution.startedAt)}</span>
                  <span>Fim {formatDateTime(execution.finishedAt)}</span>
                  <span>
                    tentativa <span className="font-mono">{execution.attempt}</span>
                  </span>
                  <span>
                    exit code: <span className="font-mono">{execution.exitCode ?? '—'}</span>
                  </span>
                </div>
                <div className="grid gap-0 md:grid-cols-2">
                  <div className="border-b border-slate-100 p-3 md:border-b-0 md:border-r">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      stdout
                    </p>
                    <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all font-mono text-xs text-slate-700">
                      {execution.stdout || '—'}
                    </pre>
                  </div>
                  <div className="p-3">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      stderr
                    </p>
                    <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all font-mono text-xs text-rose-700">
                      {execution.stderr || '—'}
                    </pre>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
