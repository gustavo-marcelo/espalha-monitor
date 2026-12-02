import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ServerStatusBadge } from '@/components/StatusBadge';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState, Spinner } from '@/components/ui/Feedback';
import { PageHeader } from '@/components/ui/PageHeader';
import { api, ApiError } from '@/lib/api';
import { formatRelative } from '@/lib/format';
import type { Job } from '@/lib/types';
import { useAuth } from '@/features/auth/useAuth';
import { jobTypeLabels } from '@/features/jobs/jobLabels';

type MaintenanceAction = 'apt-refresh' | 'apt-upgrade' | 'reboot';

interface ActionInput {
  serverId: string;
  serverName: string;
  action: MaintenanceAction;
}

export function MaintenancePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canOperate = user?.role === 'ADMIN' || user?.role === 'OPERATOR';
  const [notice, setNotice] = useState<{
    variant: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const servers = useQuery({
    queryKey: ['servers', 'maintenance'],
    queryFn: () => api.servers.list({ pageSize: 100 }),
    refetchInterval: 30_000,
  });

  const runAction = useMutation({
    mutationFn: (input: ActionInput) => api.servers.createJob(input.serverId, input.action),
    onSuccess: async (job: Job, input) => {
      if (job.requiresApproval && !job.approvedAt) {
        setNotice({
          variant: 'info',
          message: `${jobTypeLabels[job.type]} de ${input.serverName} aguardando aprovação de um ADMIN.`,
        });
      } else {
        setNotice({
          variant: 'success',
          message: `${jobTypeLabels[job.type]} de ${input.serverName} enfileirado.`,
        });
      }

      await queryClient.invalidateQueries({ queryKey: ['jobs'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['server', input.serverId] });
    },
    onError: (error) => {
      setNotice({
        variant: 'error',
        message: error instanceof ApiError ? error.message : 'Falha ao solicitar a operação.',
      });
    },
  });

  const isLoadingAction = (serverId: string, action: MaintenanceAction): boolean =>
    runAction.isPending &&
    runAction.variables?.serverId === serverId &&
    runAction.variables?.action === action;

  const confirmAndRun = (input: ActionInput, message: string): void => {
    if (window.confirm(message)) {
      runAction.mutate(input);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Manutenção"
        description="Atualização de índices, upgrade de pacotes e reinício com rastreabilidade."
      />

      {user?.role === 'OPERATOR' ? (
        <Alert variant="info" title="Aprovação obrigatória">
          Solicitações de upgrade e reinício feitas por OPERATOR ficam pendentes até a aprovação de
          um ADMIN na tela de Jobs.
        </Alert>
      ) : null}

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

      {servers.isLoading ? <Spinner label="Carregando servidores..." /> : null}
      {servers.isError ? (
        <Alert variant="error">Não foi possível carregar os servidores.</Alert>
      ) : null}

      {servers.data && servers.data.items.length === 0 ? (
        <EmptyState
          title="Nenhum servidor cadastrado"
          description="Cadastre um servidor antes de executar operações de manutenção."
          action={
            <Link
              to="/servers"
              className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-500"
            >
              Ir para servidores
            </Link>
          }
        />
      ) : null}

      {servers.data && servers.data.items.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Servidor</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Reboot</th>
                  <th className="px-4 py-3 font-medium">Última verificação</th>
                  <th className="px-4 py-3 text-right font-medium">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {servers.data.items.map((server) => (
                  <tr key={server.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link
                        to={`/servers/${server.id}`}
                        className="font-medium text-slate-900 hover:text-cyan-700"
                      >
                        {server.name}
                      </Link>
                      <p className="text-xs text-slate-500">
                        {server.address}:{server.sshPort}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <ServerStatusBadge status={server.status} />
                      {!server.enabled ? (
                        <p className="mt-1 text-xs text-slate-500">desativado</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      {server.rebootRequired ? (
                        <Badge tone="amber">pendente</Badge>
                      ) : (
                        <span className="text-xs text-slate-500">não</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatRelative(server.lastCheckAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={!canOperate || !server.enabled}
                          loading={isLoadingAction(server.id, 'apt-refresh')}
                          onClick={() =>
                            runAction.mutate({
                              serverId: server.id,
                              serverName: server.name,
                              action: 'apt-refresh',
                            })
                          }
                        >
                          Atualizar índices
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={!canOperate || !server.enabled}
                          loading={isLoadingAction(server.id, 'apt-upgrade')}
                          onClick={() =>
                            confirmAndRun(
                              {
                                serverId: server.id,
                                serverName: server.name,
                                action: 'apt-upgrade',
                              },
                              user?.role === 'ADMIN'
                                ? `Atualizar todos os pacotes de ${server.name}?`
                                : `Solicitar atualização de pacotes de ${server.name}? A execução dependerá de aprovação.`,
                            )
                          }
                        >
                          Atualizar pacotes
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={!canOperate || !server.enabled}
                          loading={isLoadingAction(server.id, 'reboot')}
                          onClick={() =>
                            confirmAndRun(
                              {
                                serverId: server.id,
                                serverName: server.name,
                                action: 'reboot',
                              },
                              user?.role === 'ADMIN'
                                ? `Reiniciar ${server.name}?`
                                : `Solicitar reinício de ${server.name}? A execução dependerá de aprovação.`,
                            )
                          }
                        >
                          {user?.role === 'ADMIN' ? 'Reiniciar' : 'Solicitar reinício'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
