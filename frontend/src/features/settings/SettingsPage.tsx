import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { api, ApiError } from '@/lib/api';
import type { ServerGroup, SshIdentity } from '@/lib/types';
import { ServerGroupFormDialog } from './ServerGroupFormDialog';
import { SshIdentityFormDialog } from './SshIdentityFormDialog';

export function SettingsPage() {
  const queryClient = useQueryClient();

  const groups = useQuery({
    queryKey: ['server-groups'],
    queryFn: api.serverGroups.list,
  });

  const identities = useQuery({
    queryKey: ['ssh-identities'],
    queryFn: api.sshIdentities.list,
  });

  const [groupError, setGroupError] = useState<string | null>(null);
  const [groupSuccess, setGroupSuccess] = useState<string | null>(null);
  const [groupDialogOpen, setGroupDialogOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<ServerGroup | null>(null);

  const [identityError, setIdentityError] = useState<string | null>(null);
  const [identitySuccess, setIdentitySuccess] = useState<string | null>(null);
  const [identityDialogOpen, setIdentityDialogOpen] = useState(false);
  const [editingIdentity, setEditingIdentity] = useState<SshIdentity | null>(null);

  const deleteGroup = useMutation({
    mutationFn: (id: string) => api.serverGroups.remove(id),
    onSuccess: async (result) => {
      setGroupSuccess(
        result.detachedServers > 0
          ? `Grupo excluído. ${result.detachedServers} servidor(es) ficaram sem grupo.`
          : 'Grupo excluído.',
      );
      setGroupError(null);
      await queryClient.invalidateQueries({ queryKey: ['server-groups'] });
      await queryClient.invalidateQueries({ queryKey: ['servers'] });
      await queryClient.invalidateQueries({ queryKey: ['server'] });
    },
    onError: (error) => {
      setGroupSuccess(null);
      setGroupError(error instanceof ApiError ? error.message : 'Falha ao excluir o grupo.');
    },
  });

  const deleteIdentity = useMutation({
    mutationFn: (id: string) => api.sshIdentities.remove(id),
    onSuccess: async () => {
      setIdentitySuccess('Identidade SSH excluída.');
      setIdentityError(null);
      await queryClient.invalidateQueries({ queryKey: ['ssh-identities'] });
      await queryClient.invalidateQueries({ queryKey: ['servers'] });
    },
    onError: (error) => {
      setIdentitySuccess(null);
      setIdentityError(
        error instanceof ApiError ? error.message : 'Falha ao excluir a identidade SSH.',
      );
    },
  });

  const openCreateGroup = (): void => {
    setEditingGroup(null);
    setGroupDialogOpen(true);
  };

  const openEditGroup = (group: ServerGroup): void => {
    setEditingGroup(group);
    setGroupDialogOpen(true);
  };

  const onGroupSaved = (group: ServerGroup): void => {
    setGroupSuccess(
      editingGroup ? `Grupo ${group.name} atualizado.` : `Grupo ${group.name} criado.`,
    );
    setGroupError(null);
  };

  const openCreateIdentity = (): void => {
    setEditingIdentity(null);
    setIdentityDialogOpen(true);
  };

  const openEditIdentity = (identity: SshIdentity): void => {
    setEditingIdentity(identity);
    setIdentityDialogOpen(true);
  };

  const onIdentitySaved = (identity: SshIdentity): void => {
    setIdentitySuccess(
      editingIdentity
        ? `Identidade ${identity.name} atualizada.`
        : `Identidade ${identity.name} criada.`,
    );
    setIdentityError(null);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Configurações"
        description="Grupos de servidores e identidades SSH usadas nas conexões."
      />

      <Alert variant="warning" title="Chaves privadas não passam pela API">
        Coloque o arquivo da chave em <code className="font-mono">backend/secrets/ssh/</code> e
        informe apenas o nome do arquivo no campo de referência. O backend valida o fingerprint
        SHA256 do host antes de conectar.
      </Alert>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">Grupos de servidores</h2>
            <Button size="sm" onClick={openCreateGroup}>
              Novo grupo
            </Button>
          </div>

          <div className="mt-4 space-y-3">
            {groupError ? <Alert variant="error">{groupError}</Alert> : null}
            {groupSuccess ? <Alert variant="success">{groupSuccess}</Alert> : null}
          </div>

          <div className="mt-4 border-t border-slate-100 pt-4">
            {groups.isLoading ? <p className="text-sm text-slate-500">Carregando...</p> : null}
            {groups.data && groups.data.length === 0 ? (
              <p className="text-sm text-slate-500">
                Nenhum grupo cadastrado. Clique em “Novo grupo”.
              </p>
            ) : null}
            {groups.data && groups.data.length > 0 ? (
              <ul className="divide-y divide-slate-100">
                {groups.data.map((group) => (
                  <li
                    key={group.id}
                    className="flex flex-wrap items-start justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-800">{group.name}</p>
                      <p className="text-xs text-slate-500">
                        {group.description ?? 'sem descrição'} · prioridade {group.priority} ·{' '}
                        {group._count?.servers ?? 0} servidor(es)
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="secondary" onClick={() => openEditGroup(group)}>
                        Editar
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        loading={deleteGroup.isPending && deleteGroup.variables === group.id}
                        onClick={() => {
                          const count = group._count?.servers ?? 0;
                          const suffix =
                            count > 0 ? ` ${count} servidor(es) ficarão sem grupo.` : '';

                          if (window.confirm(`Excluir o grupo ${group.name}?${suffix}`)) {
                            deleteGroup.mutate(group.id);
                          }
                        }}
                      >
                        Excluir
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">Identidades SSH</h2>
            <Button size="sm" onClick={openCreateIdentity}>
              Nova identidade
            </Button>
          </div>

          <div className="mt-4 space-y-3">
            {identityError ? <Alert variant="error">{identityError}</Alert> : null}
            {identitySuccess ? <Alert variant="success">{identitySuccess}</Alert> : null}
          </div>

          <div className="mt-4 border-t border-slate-100 pt-4">
            {identities.isLoading ? <p className="text-sm text-slate-500">Carregando...</p> : null}
            {identities.data && identities.data.length === 0 ? (
              <p className="text-sm text-slate-500">
                Nenhuma identidade cadastrada. Clique em “Nova identidade”.
              </p>
            ) : null}
            {identities.data && identities.data.length > 0 ? (
              <ul className="divide-y divide-slate-100">
                {identities.data.map((identity) => (
                  <li
                    key={identity.id}
                    className="flex flex-wrap items-start justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800">{identity.name}</p>
                      <p className="text-xs text-slate-500">
                        {identity.remoteUsername} · {identity.privateKeyRef}
                      </p>
                      <p className="truncate font-mono text-[11px] text-slate-400">
                        {identity.publicKeyFingerprint}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => openEditIdentity(identity)}
                      >
                        Editar
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        loading={
                          deleteIdentity.isPending && deleteIdentity.variables === identity.id
                        }
                        onClick={() => {
                          if (
                            window.confirm(
                              `Excluir a identidade ${identity.name}? Esta ação não pode ser desfeita.`,
                            )
                          ) {
                            deleteIdentity.mutate(identity.id);
                          }
                        }}
                      >
                        Excluir
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </Card>
      </div>

      {groupDialogOpen ? (
        <ServerGroupFormDialog
          group={editingGroup}
          onClose={() => setGroupDialogOpen(false)}
          onSaved={onGroupSaved}
        />
      ) : null}

      {identityDialogOpen ? (
        <SshIdentityFormDialog
          identity={editingIdentity}
          onClose={() => setIdentityDialogOpen(false)}
          onSaved={onIdentitySaved}
        />
      ) : null}
    </div>
  );
}
