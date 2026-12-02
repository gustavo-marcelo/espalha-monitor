import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { JobStatusBadge } from '@/components/StatusBadge';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState, Spinner } from '@/components/ui/Feedback';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/features/auth/useAuth';
import { formatDateTime } from '@/lib/format';
import type { Job, JobStatus, JobType } from '@/lib/types';
import { jobTypeLabels } from './jobLabels';

const PAGE_SIZE = 15;

const STATUS_OPTIONS: Array<{ value: JobStatus | ''; label: string }> = [
  { value: '', label: 'Todos os status' },
  { value: 'PENDING', label: 'Pendente' },
  { value: 'RUNNING', label: 'Executando' },
  { value: 'COMPLETED', label: 'Concluído' },
  { value: 'FAILED', label: 'Falhou' },
  { value: 'CANCELLED', label: 'Cancelado' },
];

const TYPE_OPTIONS: Array<{ value: JobType | ''; label: string }> = [
  { value: '', label: 'Todos os tipos' },
  ...(Object.entries(jobTypeLabels) as Array<[JobType, string]>).map(([value, label]) => ({
    value,
    label,
  })),
];

function duration(job: Job): string {
  if (!job.startedAt) {
    return '—';
  }

  const end = job.finishedAt ? new Date(job.finishedAt).getTime() : Date.now();
  const seconds = Math.max(0, Math.round((end - new Date(job.startedAt).getTime()) / 1000));

  return seconds < 60 ? `${seconds}s` : `${Math.round(seconds / 60)}min`;
}

export function JobsPage({
  title = 'Jobs',
  description = 'Fila persistente de execuções SSH, com histórico e logs por job.',
}: {
  title?: string;
  description?: string;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const serverId = searchParams.get('serverId') ?? undefined;
  const [status, setStatus] = useState<JobStatus | ''>('');
  const [type, setType] = useState<JobType | ''>('');
  const [awaitingApproval, setAwaitingApproval] = useState(false);
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState<{
    variant: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const jobs = useQuery({
    queryKey: ['jobs', { page, status, type, serverId, awaitingApproval }],
    queryFn: () =>
      api.jobs.list({
        page,
        pageSize: PAGE_SIZE,
        status: status || undefined,
        type: type || undefined,
        serverId,
        awaitingApproval: awaitingApproval || undefined,
      }),
    refetchInterval: (query) => {
      const hasActive = query.state.data?.items.some(
        (job) => job.status === 'PENDING' || job.status === 'RUNNING',
      );

      return hasActive ? 3_000 : false;
    },
  });

  const invalidate = async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: ['jobs'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const approve = useMutation({
    mutationFn: (id: string) => api.jobs.approve(id),
    onSuccess: async (job) => {
      setNotice({ variant: 'success', message: `Job ${job.id.slice(0, 8)} aprovado.` });
      await invalidate();
    },
    onError: (error) => {
      setNotice({
        variant: 'error',
        message: error instanceof ApiError ? error.message : 'Falha ao aprovar o job.',
      });
    },
  });

  const cancel = useMutation({
    mutationFn: (id: string) => api.jobs.cancel(id),
    onSuccess: async (job) => {
      setNotice({ variant: 'info', message: `Job ${job.id.slice(0, 8)} cancelado.` });
      await invalidate();
    },
    onError: (error) => {
      setNotice({
        variant: 'error',
        message: error instanceof ApiError ? error.message : 'Falha ao cancelar o job.',
      });
    },
  });

  const data = jobs.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-5">
      <PageHeader
        title={title}
        description={description}
        actions={
          serverId ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                next.delete('serverId');
                setSearchParams(next);
                setPage(1);
              }}
            >
              Remover filtro de servidor
            </Button>
          ) : undefined
        }
      />

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as JobStatus | '');
            setPage(1);
          }}
          className="sm:max-w-48"
        >
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
        <Select
          value={type}
          onChange={(event) => {
            setType(event.target.value as JobType | '');
            setPage(1);
          }}
          className="sm:max-w-64"
        >
          {TYPE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={awaitingApproval}
            onChange={(event) => {
              setAwaitingApproval(event.target.checked);
              setPage(1);
            }}
            className="h-4 w-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
          />
          Aguardando aprovação
        </label>
      </div>

      {notice ? (
        <Alert variant={notice.variant}>
          <div className="flex items-center justify-between gap-3">
            <span>{notice.message}</span>
            <button
              type="button"
              className="text-xs font-medium underline"
              onClick={() => setNotice(null)}
            >
              fechar
            </button>
          </div>
        </Alert>
      ) : null}

      {jobs.isLoading ? <Spinner label="Carregando jobs..." /> : null}
      {jobs.isError ? <Alert variant="error">Não foi possível carregar os jobs.</Alert> : null}

      {data && data.items.length === 0 ? (
        <EmptyState
          title="Nenhum job encontrado"
          description="Ações como teste de conexão e coleta de métricas geram jobs."
        />
      ) : null}

      {data && data.items.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Job</th>
                  <th className="px-4 py-3 font-medium">Servidor</th>
                  <th className="px-4 py-3 font-medium">Tipo</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Criado</th>
                  <th className="px-4 py-3 font-medium">Duração</th>
                  <th className="px-4 py-3 text-right font-medium">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((job) => (
                  <tr key={job.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link
                        to={`/jobs/${job.id}`}
                        className="font-mono text-xs font-medium text-cyan-700 hover:underline"
                      >
                        {job.id.slice(0, 8)}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      {job.server ? (
                        <Link
                          to={`/servers/${job.server.id}`}
                          className="font-medium text-slate-800 hover:text-cyan-700"
                        >
                          {job.server.name}
                        </Link>
                      ) : (
                        job.serverId.slice(0, 8)
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{jobTypeLabels[job.type]}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        <JobStatusBadge status={job.status} />
                        {job.requiresApproval && !job.approvedAt ? (
                          <Badge tone="amber">Aguardando aprovação</Badge>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{formatDateTime(job.createdAt)}</td>
                    <td className="px-4 py-3 text-slate-600">{duration(job)}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-2">
                        {job.status === 'PENDING' &&
                        job.requiresApproval &&
                        !job.approvedAt &&
                        user?.role === 'ADMIN' ? (
                          <Button
                            size="sm"
                            loading={approve.isPending && approve.variables === job.id}
                            onClick={() => approve.mutate(job.id)}
                          >
                            Aprovar
                          </Button>
                        ) : null}
                        {job.status === 'PENDING' ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={cancel.isPending && cancel.variables === job.id}
                            onClick={() => cancel.mutate(job.id)}
                          >
                            Cancelar
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
            <span>
              {data.total} job(s) · página {data.page} de {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
              >
                Anterior
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((current) => current + 1)}
              >
                Próxima
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
