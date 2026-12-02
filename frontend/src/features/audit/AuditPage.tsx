import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { EmptyState, Spinner } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/Input';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { AuditEvent } from '@/lib/types';

const PAGE_SIZE = 20;

function detailsText(event: AuditEvent): string {
  const serialized = JSON.stringify(event.details);

  return serialized.length > 120 ? `${serialized.slice(0, 117)}...` : serialized;
}

export function AuditPage() {
  const [action, setAction] = useState('');
  const [debouncedAction, setDebouncedAction] = useState('');
  const [actorId, setActorId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedAction(action.trim());
      setPage(1);
    }, 300);

    return () => window.clearTimeout(timeout);
  }, [action]);

  const users = useQuery({
    queryKey: ['users'],
    queryFn: api.users.list,
  });

  const events = useQuery({
    queryKey: ['audit', { page, action: debouncedAction, actorId, from, to }],
    queryFn: () =>
      api.audit.list({
        page,
        pageSize: PAGE_SIZE,
        action: debouncedAction || undefined,
        actorId: actorId || undefined,
        from: from ? new Date(`${from}T00:00:00.000Z`).toISOString() : undefined,
        to: to ? new Date(`${to}T23:59:59.999Z`).toISOString() : undefined,
      }),
    refetchInterval: 30_000,
  });

  const data = events.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Auditoria"
        description="Trilha de ações de usuários e do sistema sobre servidores e jobs."
      />

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Input
          placeholder="Filtrar por ação (ex.: AUTH_LOGIN)"
          value={action}
          onChange={(event) => setAction(event.target.value)}
        />
        <Select
          value={actorId}
          onChange={(event) => {
            setActorId(event.target.value);
            setPage(1);
          }}
        >
          <option value="">Todos os usuários</option>
          {users.data?.map((user) => (
            <option key={user.id} value={user.id}>
              {user.displayName}
            </option>
          ))}
        </Select>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <span className="whitespace-nowrap text-xs uppercase tracking-wide">De</span>
          <Input
            type="date"
            value={from}
            onChange={(event) => {
              setFrom(event.target.value);
              setPage(1);
            }}
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <span className="whitespace-nowrap text-xs uppercase tracking-wide">Até</span>
          <Input
            type="date"
            value={to}
            onChange={(event) => {
              setTo(event.target.value);
              setPage(1);
            }}
          />
        </label>
      </div>

      {events.isLoading ? <Spinner label="Carregando eventos..." /> : null}
      {events.isError ? (
        <Alert variant="error">Não foi possível carregar os eventos de auditoria.</Alert>
      ) : null}

      {data && data.items.length === 0 ? (
        <EmptyState title="Nenhum evento encontrado" description="Ajuste o filtro de ação." />
      ) : null}

      {data && data.items.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Data</th>
                  <th className="px-4 py-3 font-medium">Ação</th>
                  <th className="px-4 py-3 font-medium">Ator</th>
                  <th className="px-4 py-3 font-medium">Servidor</th>
                  <th className="px-4 py-3 font-medium">Detalhes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((event) => (
                  <tr key={event.id} className="align-top hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {formatDateTime(event.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs font-medium text-slate-800">
                        {event.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {event.actor ? event.actor.displayName : 'sistema'}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{event.server?.name ?? '—'}</td>
                    <td className="px-4 py-3">
                      <span
                        className="block max-w-xs truncate font-mono text-xs text-slate-500"
                        title={JSON.stringify(event.details)}
                      >
                        {detailsText(event)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
            <span>
              {data.total} evento(s) · página {data.page} de {totalPages}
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
