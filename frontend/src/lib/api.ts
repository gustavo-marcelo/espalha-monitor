import type {
  AptUpdate,
  AuditEvent,
  AuthUser,
  CreateServerGroupInput,
  CreateServerInput,
  CreateSshIdentityInput,
  DashboardSummary,
  DiskSnapshot,
  Job,
  JobStatus,
  JobType,
  LatestUpdatesResponse,
  ManagedServer,
  MetricSnapshot,
  Paginated,
  ServerGroup,
  ServerStatus,
  ServerUpdatesResponse,
  SshIdentity,
  UpdateServerGroupInput,
  UpdateServerInput,
  UpdateSshIdentityInput,
} from './types';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? '/api/v1';

interface ErrorBody {
  message?: string | string[];
  error?: string;
  code?: string;
  statusCode?: number;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: ErrorBody,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });

  if (!response.ok) {
    const text = await response.text();
    let body: ErrorBody | undefined;
    let message = `Erro HTTP ${response.status}`;

    if (text) {
      try {
        body = JSON.parse(text) as ErrorBody;
      } catch {
        message = text;
      }

      if (body) {
        if (Array.isArray(body.message)) {
          message = body.message.join('; ');
        } else if (body.message) {
          message = body.message;
        } else if (body.error) {
          message = body.error;
        }
      }
    }

    throw new ApiError(message, response.status, body);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

function queryString(params: Record<string, string | number | boolean | undefined | null>): string {
  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  }

  const serialized = search.toString();

  return serialized ? `?${serialized}` : '';
}

export const api = {
  health: () => apiRequest<{ status: string; service?: string }>('/health'),

  auth: {
    me: () => apiRequest<AuthUser>('/auth/me'),
    login: (email: string, password: string) =>
      apiRequest<{ user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }).then((response) => response.user),
    logout: () => apiRequest<void>('/auth/logout', { method: 'POST' }),
  },

  users: {
    list: () =>
      apiRequest<Array<AuthUser & { enabled: boolean; createdAt: string; updatedAt: string }>>(
        '/users',
      ),
  },

  dashboard: () => apiRequest<DashboardSummary>('/dashboard'),

  servers: {
    list: (params: {
      page?: number;
      pageSize?: number;
      search?: string;
      status?: ServerStatus;
      groupId?: string;
      enabled?: boolean;
    }) => apiRequest<Paginated<ManagedServer>>(`/servers${queryString(params)}`),
    get: (id: string) => apiRequest<ManagedServer>(`/servers/${id}`),
    create: (input: CreateServerInput) =>
      apiRequest<ManagedServer>('/servers', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    update: (id: string, input: UpdateServerInput) =>
      apiRequest<ManagedServer>(`/servers/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    deactivate: (id: string) => apiRequest<ManagedServer>(`/servers/${id}`, { method: 'DELETE' }),
    testConnection: (id: string) =>
      apiRequest<{ success: boolean; hostname: string; fingerprint: string; latencyMs: number }>(
        `/servers/${id}/test-connection`,
        { method: 'POST' },
      ),
    createJob: (
      id: string,
      action: 'metrics-snapshot' | 'disk-snapshot' | 'apt-refresh' | 'apt-upgrade' | 'reboot',
    ) =>
      apiRequest<Job>(`/servers/${id}/jobs/${action}`, {
        method: 'POST',
      }),
    updates: (
      id: string,
      params: { page?: number; pageSize?: number; securityOnly?: boolean } = {},
    ) => apiRequest<ServerUpdatesResponse>(`/servers/${id}/updates${queryString(params)}`),
  },

  serverGroups: {
    list: () => apiRequest<ServerGroup[]>('/server-groups'),
    create: (input: CreateServerGroupInput) =>
      apiRequest<ServerGroup>('/server-groups', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    update: (id: string, input: UpdateServerGroupInput) =>
      apiRequest<ServerGroup>(`/server-groups/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    remove: (id: string) =>
      apiRequest<{ id: string; deleted: boolean; detachedServers: number }>(
        `/server-groups/${id}`,
        { method: 'DELETE' },
      ),
  },

  sshIdentities: {
    list: () => apiRequest<SshIdentity[]>('/ssh-identities'),
    create: (input: CreateSshIdentityInput) =>
      apiRequest<SshIdentity>('/ssh-identities', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    update: (id: string, input: UpdateSshIdentityInput) =>
      apiRequest<SshIdentity>(`/ssh-identities/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    remove: (id: string) =>
      apiRequest<{ id: string; deleted: boolean }>(`/ssh-identities/${id}`, {
        method: 'DELETE',
      }),
  },

  jobs: {
    list: (params: {
      page?: number;
      pageSize?: number;
      serverId?: string;
      status?: JobStatus;
      type?: JobType;
      awaitingApproval?: boolean;
    }) => apiRequest<Paginated<Job>>(`/jobs${queryString(params)}`),
    get: (id: string) => apiRequest<Job>(`/jobs/${id}`),
    approve: (id: string) => apiRequest<Job>(`/jobs/${id}/approve`, { method: 'POST' }),
    cancel: (id: string) => apiRequest<Job>(`/jobs/${id}/cancel`, { method: 'POST' }),
    metrics: (serverId: string, params: { page?: number; pageSize?: number } = {}) =>
      apiRequest<Paginated<MetricSnapshot>>(
        `/jobs/servers/${serverId}/metrics${queryString(params)}`,
      ),
    disks: (serverId: string, params: { page?: number; pageSize?: number } = {}) =>
      apiRequest<Paginated<DiskSnapshot>>(`/jobs/servers/${serverId}/disks${queryString(params)}`),
    aptUpdates: (serverId: string, params: { page?: number; pageSize?: number } = {}) =>
      apiRequest<Paginated<AptUpdate>>(
        `/jobs/servers/${serverId}/apt-updates${queryString(params)}`,
      ),
  },

  audit: {
    list: (
      params: {
        page?: number;
        pageSize?: number;
        action?: string;
        actorId?: string;
        from?: string;
        to?: string;
      } = {},
    ) => apiRequest<Paginated<AuditEvent>>(`/audit-events${queryString(params)}`),
  },

  updates: {
    list: (params: { securityOnly?: boolean } = {}) =>
      apiRequest<LatestUpdatesResponse>(`/updates${queryString(params)}`),
  },
};
