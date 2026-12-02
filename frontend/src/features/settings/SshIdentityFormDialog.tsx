import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { api, ApiError } from '@/lib/api';
import type { SshIdentity } from '@/lib/types';

interface SshIdentityFormDialogProps {
  identity?: SshIdentity | null;
  onClose: () => void;
  onSaved: (identity: SshIdentity) => void;
}

interface FormState {
  name: string;
  remoteUsername: string;
  privateKeyRef: string;
  publicKeyFingerprint: string;
}

function initialState(identity?: SshIdentity | null): FormState {
  if (!identity) {
    return {
      name: '',
      remoteUsername: 'servermanager',
      privateKeyRef: '',
      publicKeyFingerprint: '',
    };
  }

  return {
    name: identity.name,
    remoteUsername: identity.remoteUsername,
    privateKeyRef: identity.privateKeyRef,
    publicKeyFingerprint: identity.publicKeyFingerprint,
  };
}

export function SshIdentityFormDialog({ identity, onClose, onSaved }: SshIdentityFormDialogProps) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(() => initialState(identity));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const update = (field: keyof FormState, value: string): void => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const onSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setError(null);
    setSaving(true);

    try {
      const payload = {
        name: form.name.trim(),
        remoteUsername: form.remoteUsername.trim(),
        privateKeyRef: form.privateKeyRef.trim(),
        publicKeyFingerprint: form.publicKeyFingerprint.trim(),
      };

      const saved = identity
        ? await api.sshIdentities.update(identity.id, payload)
        : await api.sshIdentities.create(payload);

      await queryClient.invalidateQueries({ queryKey: ['ssh-identities'] });
      await queryClient.invalidateQueries({ queryKey: ['servers'] });
      await queryClient.invalidateQueries({ queryKey: ['server'] });
      onSaved(saved);
      onClose();
    } catch (saveError) {
      setError(
        saveError instanceof ApiError
          ? saveError.message
          : 'Não foi possível salvar a identidade SSH.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      title={identity ? `Editar ${identity.name}` : 'Nova identidade SSH'}
      description="A chave privada precisa existir em backend/secrets/ssh. O fingerprint é o da chave de host do servidor."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="identity-form" loading={saving}>
            {identity ? 'Salvar alterações' : 'Criar identidade'}
          </Button>
        </>
      }
    >
      <form id="identity-form" className="space-y-4" onSubmit={onSubmit}>
        {error ? <Alert variant="error">{error}</Alert> : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome" htmlFor="identity-name" required>
            <Input
              id="identity-name"
              required
              value={form.name}
              onChange={(event) => update('name', event.target.value)}
              placeholder="prod-web"
            />
          </Field>

          <Field label="Usuário remoto" htmlFor="identity-user" required>
            <Input
              id="identity-user"
              required
              value={form.remoteUsername}
              onChange={(event) => update('remoteUsername', event.target.value)}
              placeholder="servermanager"
            />
          </Field>
        </div>

        <Field
          label="Arquivo da chave privada"
          htmlFor="identity-key"
          required
          hint="Nome do arquivo em backend/secrets/ssh, ex.: prod-web-01"
        >
          <Input
            id="identity-key"
            required
            value={form.privateKeyRef}
            onChange={(event) => update('privateKeyRef', event.target.value)}
            placeholder="prod-web-01"
          />
        </Field>

        <Field
          label="Fingerprint SHA256 do host"
          htmlFor="identity-fingerprint"
          required
          hint="Saída de ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub"
        >
          <Input
            id="identity-fingerprint"
            required
            value={form.publicKeyFingerprint}
            onChange={(event) => update('publicKeyFingerprint', event.target.value)}
            placeholder="SHA256:..."
            className="font-mono text-xs"
          />
        </Field>
      </form>
    </Dialog>
  );
}
