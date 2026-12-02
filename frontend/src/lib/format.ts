const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];

export function formatBytes(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }

  const bytes = typeof value === 'string' ? Number(value) : value;

  if (!Number.isFinite(bytes) || bytes < 0) {
    return '—';
  }

  if (bytes === 0) {
    return '0 B';
  }

  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), BYTE_UNITS.length - 1);
  const amount = bytes / 1024 ** exponent;
  const digits = amount >= 10 || exponent === 0 ? 0 : 1;

  return `${amount.toFixed(digits)} ${BYTE_UNITS[exponent]}`;
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }

  return `${value.toFixed(1)}%`;
}

export function formatUptime(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) {
    return '—';
  }

  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);

  if (days > 0) {
    return `${days}d ${hours}h`;
  }

  if (hours > 0) {
    return `${hours}h ${minutes}min`;
  }

  return `${minutes}min`;
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) {
    return '—';
  }

  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value));
}

export function formatRelative(value: string | null | undefined): string {
  if (!value) {
    return 'nunca';
  }

  const diff = Date.now() - new Date(value).getTime();
  const seconds = Math.round(diff / 1000);

  if (seconds < 60) {
    return `${seconds}s atrás`;
  }

  const minutes = Math.round(seconds / 60);

  if (minutes < 60) {
    return `${minutes}min atrás`;
  }

  const hours = Math.round(minutes / 60);

  if (hours < 24) {
    return `${hours}h atrás`;
  }

  return `${Math.round(hours / 24)}d atrás`;
}

export function memoryUsage(snapshot: {
  memoryTotal: string | null;
  memoryAvailable: string | null;
}): number | null {
  if (!snapshot.memoryTotal || !snapshot.memoryAvailable) {
    return null;
  }

  const total = Number(snapshot.memoryTotal);
  const available = Number(snapshot.memoryAvailable);

  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(available)) {
    return null;
  }

  return ((total - available) / total) * 100;
}
