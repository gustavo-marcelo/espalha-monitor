import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { api, ApiError } from '@/lib/api';
import type { ManagedServer } from '@/lib/types';

interface ServerFormDialogProps {
  server?: ManagedServer | null;
  onClose: () => void;
  onSaved: (server: ManagedServer) => void;
}

interface FormState {
  name: string;
  address: string;
  sshPort: string;
  sshUsername: string;
  identityId: string;
  groupId: string;
  hostname: string;
  enabled: boolean;
}

function initialState(server?: ManagedServer | null): FormState {
  if (!server) {
    return {
      name: '',
      address: '',
      sshPort: '22',
      sshUsername: 'servermanager',
      identityId: '',
      groupId: '',
      hostname: '',
      enabled: true,
    };
  }

  return {
    name: server.name,
    address: server.address,
    sshPort: String(server.sshPort),
    sshUsername: server.sshUsername,
    identityId: server.identity?.id ?? '',
    groupId: server.groupId ?? server.group?.id ?? '',
    hostname: server.hostname ?? '',
    enabled: server.enabled,
  };
}

export function ServerFormDialog({ server, onClose, onSaved }: ServerFormDialogProps) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(() => initialState(server));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const groups = useQuery({
    queryKey: ['server-groups'],
    queryFn: api.serverGroups.list,
  });

  const identities = useQuery({
    queryKey: ['ssh-identities'],
    queryFn: api.sshIdentities.list,
  });

  const update = (field: keyof FormState, value: string | boolean): void => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const onSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setError(null);

    const sshPort = Number(form.sshPort);

    if (!Number.isInteger(sshPort) || sshPort < 1 || sshPort > 65535) {
      setError('A porta SSH deve estar entre 1 e 65535.');
      return;
    }

    if (!form.identityId) {
      setError('Selecione uma identidade SSH. Cadastre uma em Configurações se necessário.');
      return;
    }

    setSaving(true);

    try {
      const payload = {
        name: form.name.trim(),
        address: form.address.trim(),
        sshPort,
        sshUsername: form.sshUsername.trim(),
        identityId: form.identityId,
        groupId: form.groupId || (server ? null : undefined),
        hostname: form.hostname.trim() || undefined,
        enabled: form.enabled,
      };

      const saved = server
        ? await api.servers.update(server.id, payload)
        : await api.servers.create(payload);

      await queryClient.invalidateQueries({ queryKey: ['servers'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onSaved(saved);
      onClose();
    } catch (saveError) {
      setError(
        saveError instanceof ApiError ? saveError.message : 'Não foi possível salvar o servidor.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      title={server ? `Editar ${server.name}` : 'Novo servidor'}
      description="O servidor precisa de uma identidade SSH e da chave privada correspondente no backend."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="server-form" loading={saving}>
            {server ? 'Salvar alterações' : 'Cadastrar servidor'}
          </Button>
        </>
      }
    >
      <form id="server-form" className="space-y-4" onSubmit={onSubmit}>
        {error ? <Alert variant="error">{error}</Alert> : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome" htmlFor="server-name" required>
            <Input
              id="server-name"
              required
              value={form.name}
              onChange={(event) => update('name', event.target.value)}
              placeholder="web-01"
            />
          </Field>

          <Field
            label="Hostname"
            htmlFor="server-hostname"
            hint="Opcional; descoberto no teste SSH."
          >
            <Input
              id="server-hostname"
              value={form.hostname}
              onChange={(event) => update('hostname', event.target.value)}
              placeholder="web-01.local"
            />
          </Field>

          <Field label="Endereço" htmlFor="server-address" required>
            <Input
              id="server-address"
              required
              value={form.address}
              onChange={(event) => update('address', event.target.value)}
              placeholder="10.0.0.10"
            />
          </Field>

          <Field label="Porta SSH" htmlFor="server-port" required>
            <Input
              id="server-port"
              type="number"
              min={1}
              max={65535}
              required
              value={form.sshPort}
              onChange={(event) => update('sshPort', event.target.value)}
            />
          </Field>

          <Field label="Usuário SSH" htmlFor="server-user" required>
            <Input
              id="server-user"
              required
              value={form.sshUsername}
              onChange={(event) => update('sshUsername', event.target.value)}
              placeholder="servermanager"
            />
          </Field>

          <Field label="Grupo" htmlFor="server-group">
            <Select
              id="server-group"
              value={form.groupId}
              onChange={(event) => update('groupId', event.target.value)}
            >
              <option value="">Sem grupo</option>
              {groups.data?.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field
          label="Identidade SSH"
          htmlFor="server-identity"
          required
          hint={
            identities.data?.length
              ? undefined
              : 'Nenhuma identidade cadastrada. Crie uma em Configurações.'
          }
        >
          <Select
            id="server-identity"
            required
            value={form.identityId}
            onChange={(event) => update('identityId', event.target.value)}
          >
            <option value="">Selecione...</option>
            {identities.data?.map((identity) => (
              <option key={identity.id} value={identity.id}>
                {identity.name} ({identity.remoteUsername})
              </option>
            ))}
          </Select>
        </Field>

        {!identities.isLoading && !identities.data?.length ? (
          <p className="text-xs text-slate-500">
            Cadastre uma identidade SSH em{' '}
            <Link to="/settings" className="font-medium text-cyan-700 underline">
              Configurações
            </Link>
            .
          </p>
        ) : null}

        {server ? (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(event) => update('enabled', event.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
            />
            Servidor habilitado para monitoramento
          </label>
        ) : null}
      </form>
    </Dialog>
  );
}
