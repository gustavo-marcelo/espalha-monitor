import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ServerStatusBadge } from '@/components/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { Alert } from '@/components/ui/Alert';
import { Card } from '@/components/ui/Card';
import { EmptyState, Spinner } from '@/components/ui/Feedback';
import { PageHeader } from '@/components/ui/PageHeader';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';

export function UpdatesPage() {
  const [securityOnly, setSecurityOnly] = useState(false);

  const updates = useQuery({
    queryKey: ['updates', { securityOnly }],
    queryFn: () => api.updates.list({ securityOnly }),
    refetchInterval: 60_000,
  });

  const items = updates.data?.items ?? [];
  const totals = items.reduce(
    (accumulator, item) => ({
      packages: accumulator.packages + item.inventory.packageCount,
      security: accumulator.security + item.inventory.securityCount,
      reboot: accumulator.reboot + (item.inventory.rebootRequired ? 1 : 0),
      servers: accumulator.servers + (item.inventory.packageCount > 0 ? 1 : 0),
    }),
    { packages: 0, security: 0, reboot: 0, servers: 0 },
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Atualizações"
        description="Inventário APT por servidor, com classificação de segurança pela origem do repositório."
      />

      {updates.isLoading ? <Spinner label="Carregando inventários..." /> : null}
      {updates.isError ? (
        <Alert variant="error">Não foi possível carregar os inventários de atualizações.</Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <p className="text-sm text-slate-500">Servidores com atualizações</p>
          <p className="mt-2 text-3xl font-semibold text-slate-900">{totals.servers}</p>
        </Card>
        <Card>
          <p className="text-sm text-slate-500">Pacotes pendentes</p>
          <p className="mt-2 text-3xl font-semibold text-slate-900">{totals.packages}</p>
        </Card>
        <Card>
          <p className="text-sm text-slate-500">Atualizações de segurança</p>
          <p className="mt-2 text-3xl font-semibold text-rose-600">{totals.security}</p>
        </Card>
        <Card>
          <p className="text-sm text-slate-500">Reboot pendente</p>
          <p className="mt-2 text-3xl font-semibold text-amber-600">{totals.reboot}</p>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={securityOnly}
            onChange={(event) => setSecurityOnly(event.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
          />
          Mostrar apenas servidores com atualizações de segurança
        </label>
        {updates.data ? (
          <span className="text-xs text-slate-500">
            Atualizado em {formatDateTime(updates.data.generatedAt)}
          </span>
        ) : null}
      </div>

      {!updates.isLoading && items.length === 0 ? (
        <EmptyState
          title={
            securityOnly ? 'Nenhum servidor com atualizações de segurança' : 'Nenhum inventário APT'
          }
          description={
            securityOnly
              ? 'Desmarque o filtro para ver todos os servidores.'
              : 'Abra um servidor e use “Atualizar índices” para gerar o primeiro inventário.'
          }
        />
      ) : null}

      {items.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Servidor</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Pacotes</th>
                  <th className="px-4 py-3 font-medium">Segurança</th>
                  <th className="px-4 py-3 font-medium">Reboot</th>
                  <th className="px-4 py-3 font-medium">Coletado</th>
                  <th className="px-4 py-3 text-right font-medium">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr key={item.inventory.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link
                        to={`/servers/${item.server.id}`}
                        className="font-medium text-slate-900 hover:text-cyan-700"
                      >
                        {item.server.name}
                      </Link>
                      <p className="text-xs text-slate-500">
                        {item.server.address}:{item.server.sshPort}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <ServerStatusBadge status={item.server.status} />
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone="slate">{item.inventory.packageCount}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      {item.inventory.securityCount > 0 ? (
                        <Badge tone="rose">{item.inventory.securityCount} de segurança</Badge>
                      ) : (
                        <Badge tone="emerald">em dia</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {item.inventory.rebootRequired ? (
                        <Badge tone="amber">pendente</Badge>
                      ) : (
                        <span className="text-xs text-slate-500">não</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatDateTime(item.inventory.collectedAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/servers/${item.server.id}`}
                        className="rounded-md px-2 py-1 text-xs font-medium text-cyan-700 hover:bg-cyan-50"
                      >
                        Ver detalhes
                      </Link>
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
