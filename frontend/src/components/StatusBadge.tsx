import type { JobStatus, ServerStatus } from '@/lib/types';
import { Badge } from './ui/Badge';

const serverTones: Record<ServerStatus, 'slate' | 'emerald' | 'rose' | 'amber' | 'sky'> = {
  UNKNOWN: 'slate',
  ONLINE: 'emerald',
  OFFLINE: 'rose',
  DEGRADED: 'amber',
  MAINTENANCE: 'sky',
};

const serverLabels: Record<ServerStatus, string> = {
  UNKNOWN: 'Desconhecido',
  ONLINE: 'Online',
  OFFLINE: 'Offline',
  DEGRADED: 'Degradado',
  MAINTENANCE: 'Manutenção',
};

const jobTones: Record<JobStatus, 'slate' | 'emerald' | 'rose' | 'amber' | 'sky'> = {
  PENDING: 'slate',
  RUNNING: 'sky',
  COMPLETED: 'emerald',
  FAILED: 'rose',
  CANCELLED: 'amber',
};

const jobLabels: Record<JobStatus, string> = {
  PENDING: 'Pendente',
  RUNNING: 'Executando',
  COMPLETED: 'Concluído',
  FAILED: 'Falhou',
  CANCELLED: 'Cancelado',
};

export function ServerStatusBadge({ status }: { status: ServerStatus }) {
  return (
    <Badge tone={serverTones[status]}>
      <span
        aria-hidden
        className={`h-1.5 w-1.5 rounded-full ${
          status === 'ONLINE'
            ? 'bg-emerald-500'
            : status === 'OFFLINE'
              ? 'bg-rose-500'
              : status === 'DEGRADED'
                ? 'bg-amber-500'
                : status === 'MAINTENANCE'
                  ? 'bg-sky-500'
                  : 'bg-slate-400'
        }`}
      />
      {serverLabels[status]}
    </Badge>
  );
}

export function JobStatusBadge({ status }: { status: JobStatus }) {
  return (
    <Badge tone={jobTones[status]}>
      {status === 'RUNNING' ? (
        <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-500" />
      ) : null}
      {jobLabels[status]}
    </Badge>
  );
}
