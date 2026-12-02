import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { api, ApiError } from '@/lib/api';
import type { ServerGroup } from '@/lib/types';

interface ServerGroupFormDialogProps {
  group?: ServerGroup | null;
  onClose: () => void;
  onSaved: (group: ServerGroup) => void;
}

interface FormState {
  name: string;
  description: string;
  priority: string;
}

function initialState(group?: ServerGroup | null): FormState {
  if (!group) {
    return { name: '', description: '', priority: '100' };
  }

  return {
    name: group.name,
    description: group.description ?? '',
    priority: String(group.priority),
  };
}

export function ServerGroupFormDialog({ group, onClose, onSaved }: ServerGroupFormDialogProps) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(() => initialState(group));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const update = (field: keyof FormState, value: string): void => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const onSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setError(null);

    const priority = Number(form.priority);

    if (!Number.isInteger(priority) || priority < 0 || priority > 1000) {
      setError('A prioridade deve estar entre 0 e 1000.');
      return;
    }

    setSaving(true);

    try {
      const base = {
        name: form.name.trim(),
        priority,
      };

      const saved = group
        ? await api.serverGroups.update(group.id, {
            ...base,
            description: form.description.trim() || null,
          })
        : await api.serverGroups.create({
            ...base,
            description: form.description.trim() || undefined,
          });

      await queryClient.invalidateQueries({ queryKey: ['server-groups'] });
      await queryClient.invalidateQueries({ queryKey: ['servers'] });
      await queryClient.invalidateQueries({ queryKey: ['server'] });
      onSaved(saved);
      onClose();
    } catch (saveError) {
      setError(
        saveError instanceof ApiError ? saveError.message : 'Não foi possível salvar o grupo.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      title={group ? `Editar ${group.name}` : 'Novo grupo'}
      description="Grupos organizam servidores e definem a ordem de exibição."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="group-form" loading={saving}>
            {group ? 'Salvar alterações' : 'Criar grupo'}
          </Button>
        </>
      }
    >
      <form id="group-form" className="space-y-4" onSubmit={onSubmit}>
        {error ? <Alert variant="error">{error}</Alert> : null}

        <Field label="Nome" htmlFor="group-name" required>
          <Input
            id="group-name"
            required
            value={form.name}
            onChange={(event) => update('name', event.target.value)}
            placeholder="Produção"
          />
        </Field>

        <Field label="Descrição" htmlFor="group-description">
          <Input
            id="group-description"
            value={form.description}
            onChange={(event) => update('description', event.target.value)}
            placeholder="Servidores de produção"
          />
        </Field>

        <Field
          label="Prioridade"
          htmlFor="group-priority"
          hint="Menor valor aparece primeiro (0 a 1000)."
        >
          <Input
            id="group-priority"
            type="number"
            min={0}
            max={1000}
            value={form.priority}
            onChange={(event) => update('priority', event.target.value)}
          />
        </Field>
      </form>
    </Dialog>
  );
}
