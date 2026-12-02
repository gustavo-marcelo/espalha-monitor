export type UserRole = 'ADMIN' | 'OPERATOR' | 'VIEWER';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
}

export type ServerStatus = 'UNKNOWN' | 'ONLINE' | 'OFFLINE' | 'DEGRADED' | 'MAINTENANCE';

export interface ServerGroup {
  id: string;
  name: string;
  description: string | null;
  priority: number;
  createdAt: string;
  _count?: { servers: number };
}

export interface SshIdentity {
  id: string;
  name: string;
  remoteUsername: string;
  privateKeyRef: string;
  publicKeyFingerprint: string;
  createdAt: string;
}

export interface ManagedServer {
  id: string;
  name: string;
  address: string;
  sshPort: number;
  sshUsername: string;
  hostname: string | null;
  distribution: string | null;
  distributionVersion: string | null;
  kernelVersion: string | null;
  status: ServerStatus;
  enabled: boolean;
  rebootRequired: boolean;
  lastSeenAt: string | null;
  lastCheckAt: string | null;
  createdAt: string;
  updatedAt: string;
  groupId?: string | null;
  group?: { id: string; name: string } | null;
  identity?: Pick<SshIdentity, 'id' | 'name' | 'remoteUsername' | 'publicKeyFingerprint'> | null;
}

export type JobType =
  | 'CONNECTION_TEST'
  | 'METRICS_SNAPSHOT'
  | 'DISK_SNAPSHOT'
  | 'APT_REFRESH'
  | 'APT_UPGRADE'
  | 'REBOOT';

export type JobStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

export interface JobExecution {
  id: string;
  jobId?: string;
  attempt: number;
  startedAt: string;
  finishedAt: string | null;
  exitCode: number | null;
  stdout: string | null;
  stderr: string | null;
  createdAt: string;
}

export interface Job {
  id: string;
  serverId: string;
  type: JobType;
  status: JobStatus;
  payload: Record<string, unknown>;
  error: string | null;
  requiresApproval: boolean;
  approvedById: string | null;
  approvedAt: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  server?: ManagedServer;
  executions?: JobExecution[];
}

export interface MetricSnapshot {
  id: string;
  serverId: string;
  cpuCores: number | null;
  cpuLoad1: number | null;
  cpuLoad5: number | null;
  cpuLoad15: number | null;
  memoryTotal: string | null;
  memoryFree: string | null;
  memoryAvailable: string | null;
  diskTotal: string | null;
  diskFree: string | null;
  uptimeSeconds: number | null;
  createdAt: string;
}

export interface DiskSnapshot {
  id: string;
  serverId: string;
  filesystem: string;
  size: string | null;
  used: string | null;
  available: string | null;
  usePercent: number | null;
  mountpoint: string;
  createdAt: string;
}

export interface AptUpdate {
  id: string;
  serverId?: string;
  packageName: string;
  currentVersion: string | null;
  candidateVersion: string | null;
  origin: string | null;
  isSecurity: boolean;
  createdAt?: string;
}

export interface AptInventory {
  id: string;
  serverId?: string;
  jobId: string | null;
  collectedAt: string;
  packageCount: number;
  securityCount: number;
  rebootRequired: boolean;
}

export interface ServerUpdatesResponse {
  inventory: AptInventory | null;
  items: AptUpdate[];
  page: number;
  pageSize: number;
  total: number;
  securityTotal: number;
}

export interface LatestUpdatesItem {
  server: {
    id: string;
    name: string;
    address: string;
    sshPort: number;
    status: ServerStatus;
    enabled: boolean;
  };
  inventory: AptInventory;
}

export interface LatestUpdatesResponse {
  items: LatestUpdatesItem[];
  generatedAt: string;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface DashboardSummary {
  servers: {
    total: number;
    enabled: number;
    offline: number;
    byStatus: Record<ServerStatus, number>;
  };
  jobs: {
    pending: number;
    running: number;
    failed24h: number;
    completed24h: number;
  };
  updates: {
    serversWithUpdates: number;
    totalPackages: number;
    securityUpdates: number;
    rebootRequired: number;
  };
  alerts: {
    diskUsage: number;
    diskAlertPercent: number;
  };
  groups: number;
  generatedAt: string;
}

export interface AuditEvent {
  id: string;
  actorId: string | null;
  serverId: string | null;
  action: string;
  details: Record<string, unknown>;
  createdAt: string;
  actor: { id: string; email: string; displayName: string } | null;
  server: { id: string; name: string } | null;
}

export interface CreateServerInput {
  name: string;
  address: string;
  sshPort: number;
  sshUsername: string;
  identityId: string;
  groupId?: string | null;
  hostname?: string;
  enabled?: boolean;
}

export type UpdateServerInput = Partial<CreateServerInput>;

export interface CreateServerGroupInput {
  name: string;
  description?: string;
  priority?: number;
}

export interface UpdateServerGroupInput {
  name?: string;
  description?: string | null;
  priority?: number;
}

export interface CreateSshIdentityInput {
  name: string;
  remoteUsername: string;
  privateKeyRef: string;
  publicKeyFingerprint: string;
}

export type UpdateSshIdentityInput = Partial<CreateSshIdentityInput>;
