import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ServerStatusBadge } from '@/components/StatusBadge';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { EmptyState, Spinner } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/Input';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import { api, ApiError } from '@/lib/api';
import { formatRelative } from '@/lib/format';
import type { ManagedServer, ServerStatus } from '@/lib/types';
import { useAuth } from '@/features/auth/useAuth';
import { ServerFormDialog } from './ServerFormDialog';

const STATUS_OPTIONS: Array<{ value: ServerStatus | ''; label: string }> = [
  { value: '', label: 'Todos os status' },
  { value: 'ONLINE', label: 'Online' },
  { value: 'OFFLINE', label: 'Offline' },
  { value: 'DEGRADED', label: 'Degradado' },
  { value: 'MAINTENANCE', label: 'Manutenção' },
  { value: 'UNKNOWN', label: 'Desconhecido' },
];

const PAGE_SIZE = 10;

interface Notice {
  variant: 'success' | 'error' | 'info';
  message: string;
}

export function ServersPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canOperate = user?.role === 'ADMIN' || user?.role === 'OPERATOR';
  const canDelete = user?.role === 'ADMIN';

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState<ServerStatus | ''>('');
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingServer, setEditingServer] = useState<ManagedServer | null>(null);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);

    return () => window.clearTimeout(timeout);
  }, [search]);

  const servers = useQuery({
    queryKey: ['servers', { page, search: debouncedSearch, status }],
    queryFn: () =>
      api.servers.list({
        page,
        pageSize: PAGE_SIZE,
        search: debouncedSearch || undefined,
        status: status || undefined,
      }),
    refetchInterval: 30_000,
  });

  const invalidate = async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: ['servers'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const testConnection = useMutation({
    mutationFn: (id: string) => api.servers.testConnection(id),
    onSuccess: async (result) => {
      setNotice({
        variant: 'success',
        message: `Conexão validada com ${result.hostname} em ${result.latencyMs} ms.`,
      });
      await invalidate();
    },
    onError: (error) => {
      setNotice({
        variant: 'error',
        message: error instanceof ApiError ? error.message : 'Falha ao testar a conexão.',
      });
    },
  });

  const deactivate = useMutation({
    mutationFn: (id: string) => api.servers.deactivate(id),
    onSuccess: async (server) => {
      setNotice({ variant: 'info', message: `Servidor ${server.name} desativado.` });
      await invalidate();
    },
    onError: (error) => {
      setNotice({
        variant: 'error',
        message: error instanceof ApiError ? error.message : 'Falha ao desativar o servidor.',
      });
    },
  });

  const openCreate = (): void => {
    setEditingServer(null);
    setFormOpen(true);
  };

  const openEdit = (server: ManagedServer): void => {
    setEditingServer(server);
    setFormOpen(true);
  };

  const onSaved = (server: ManagedServer): void => {
    setNotice({
      variant: 'success',
      message: editingServer
        ? `Servidor ${server.name} atualizado.`
        : `Servidor ${server.name} cadastrado.`,
    });
  };

  const data = servers.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Servidores"
        description="Cadastro, status e testes de conexão SSH dos servidores gerenciados."
        actions={
          canOperate ? (
            <Button onClick={openCreate}>Novo servidor</Button>
          ) : (
            <span className="text-xs text-slate-500">Perfil somente leitura</span>
          )
        }
      />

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

      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          placeholder="Buscar por nome, endereço ou hostname"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="sm:max-w-sm"
        />
        <Select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as ServerStatus | '');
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
      </div>

      {servers.isLoading ? <Spinner label="Carregando servidores..." /> : null}
      {servers.isError ? (
        <Alert variant="error">Não foi possível carregar os servidores.</Alert>
      ) : null}

      {data && data.items.length === 0 ? (
        <EmptyState
          title="Nenhum servidor encontrado"
          description={
            debouncedSearch || status
              ? 'Ajuste os filtros para ver outros resultados.'
              : 'Cadastre o primeiro servidor para iniciar o monitoramento.'
          }
          action={canOperate ? <Button onClick={openCreate}>Cadastrar servidor</Button> : undefined}
        />
      ) : null}

      {data && data.items.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Servidor</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Endereço</th>
                  <th className="px-4 py-3 font-medium">Grupo</th>
                  <th className="px-4 py-3 font-medium">Última verificação</th>
                  <th className="px-4 py-3 text-right font-medium">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((server) => (
                  <tr key={server.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link
                        to={`/servers/${server.id}`}
                        className="font-medium text-slate-900 hover:text-cyan-700"
                      >
                        {server.name}
                      </Link>
                      <p className="text-xs text-slate-500">{server.hostname ?? 'sem hostname'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <ServerStatusBadge status={server.status} />
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {server.address}:{server.sshPort}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{server.group?.name ?? '—'}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatRelative(server.lastCheckAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-2">
                        <Link
                          to={`/servers/${server.id}`}
                          className="rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                        >
                          Detalhes
                        </Link>
                        {canOperate ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={
                              testConnection.isPending && testConnection.variables === server.id
                            }
                            onClick={() => testConnection.mutate(server.id)}
                          >
                            Testar
                          </Button>
                        ) : null}
                        {canOperate ? (
                          <Button size="sm" variant="ghost" onClick={() => openEdit(server)}>
                            Editar
                          </Button>
                        ) : null}
                        {canDelete ? (
                          <Button
                            size="sm"
                            variant="danger"
                            loading={deactivate.isPending && deactivate.variables === server.id}
                            onClick={() => {
                              if (window.confirm(`Desativar o servidor ${server.name}?`)) {
                                deactivate.mutate(server.id);
                              }
                            }}
                          >
                            Desativar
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
              {data.total} servidor(es) · página {data.page} de {totalPages}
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

      {formOpen ? (
        <ServerFormDialog
          server={editingServer}
          onClose={() => setFormOpen(false)}
          onSaved={onSaved}
        />
      ) : null}
    </div>
  );
}
