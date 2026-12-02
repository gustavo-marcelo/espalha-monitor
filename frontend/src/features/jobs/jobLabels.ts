import type { JobType } from '@/lib/types';

export const jobTypeLabels: Record<JobType, string> = {
  CONNECTION_TEST: 'Teste de conexão',
  METRICS_SNAPSHOT: 'Coleta de métricas',
  DISK_SNAPSHOT: 'Coleta de discos',
  APT_REFRESH: 'Atualização de índices APT',
  APT_UPGRADE: 'Upgrade de pacotes',
  REBOOT: 'Reinicialização',
};
