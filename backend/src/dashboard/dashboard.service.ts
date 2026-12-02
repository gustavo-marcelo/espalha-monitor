import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JobStatus, ServerStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UpdatesService } from '../updates/updates.service';

const DAY_MS = 24 * 60 * 60 * 1000;

const SERVER_STATUSES: ServerStatus[] = [
  ServerStatus.UNKNOWN,
  ServerStatus.ONLINE,
  ServerStatus.OFFLINE,
  ServerStatus.DEGRADED,
  ServerStatus.MAINTENANCE,
];

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly updatesService: UpdatesService,
    private readonly configService: ConfigService,
  ) {}

  async summary() {
    const since = new Date(Date.now() - DAY_MS);

    const [
      totalServers,
      enabledServers,
      serversByStatus,
      groups,
      pendingJobs,
      runningJobs,
      failed24h,
      completed24h,
    ] = await this.prisma.$transaction([
      this.prisma.managedServer.count(),
      this.prisma.managedServer.count({ where: { enabled: true } }),
      this.prisma.managedServer.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      this.prisma.serverGroup.count(),
      this.prisma.job.count({ where: { status: JobStatus.PENDING } }),
      this.prisma.job.count({ where: { status: JobStatus.RUNNING } }),
      this.prisma.job.count({
        where: { status: JobStatus.FAILED, createdAt: { gte: since } },
      }),
      this.prisma.job.count({
        where: { status: JobStatus.COMPLETED, createdAt: { gte: since } },
      }),
    ]);

    const byStatus = Object.fromEntries(SERVER_STATUSES.map((status) => [status, 0])) as Record<
      ServerStatus,
      number
    >;

    for (const row of serversByStatus) {
      byStatus[row.status] = row._count._all;
    }

    const offline = byStatus.OFFLINE + byStatus.DEGRADED;
    const updates = await this.updatesService.summary();
    const diskAlertPercent = this.configService.get<number>('DISK_ALERT_PERCENT', 90);
    const diskAlertRows = await this.prisma.$queryRaw<{ count: number }[]>`
      SELECT COUNT(DISTINCT server_id)::int AS count
      FROM (
        SELECT DISTINCT ON (server_id, mountpoint) server_id, use_percent
        FROM disk_snapshot
        WHERE use_percent IS NOT NULL
        ORDER BY server_id, mountpoint, created_at DESC
      ) latest
      WHERE use_percent >= ${diskAlertPercent}
    `;
    const diskUsage = diskAlertRows[0]?.count ?? 0;

    return {
      servers: {
        total: totalServers,
        enabled: enabledServers,
        offline,
        byStatus,
      },
      jobs: {
        pending: pendingJobs,
        running: runningJobs,
        failed24h,
        completed24h,
      },
      updates,
      alerts: {
        diskUsage,
        diskAlertPercent,
      },
      groups,
      generatedAt: new Date().toISOString(),
    };
  }
}
