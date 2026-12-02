import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { JobStatus } from '@/lib/types';

const ACTIVE_STATUSES: JobStatus[] = ['PENDING', 'RUNNING'];

export function useJobPolling(jobId: string | null) {
  return useQuery({
    queryKey: ['job', jobId],
    queryFn: () => api.jobs.get(jobId as string),
    enabled: Boolean(jobId),
    refetchInterval: (query) => {
      const job = query.state.data;

      return job && ACTIVE_STATUSES.includes(job.status) ? 2_000 : false;
    },
  });
}
