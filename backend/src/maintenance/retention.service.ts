import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { JobStatus } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const INTERVAL_MS = DAY_MS;

@Injectable()
export class RetentionService {
  private readonly logger = new Logger(RetentionService.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly configService: ConfigService,
  ) {}

  @Interval(INTERVAL_MS)
  async cleanup(): Promise<void> {
    if (this.running) {
      return;
    }

    this.running = true;

    try {
      const days = this.configService.get<number>('RETENTION_DAYS', 30);
      const cutoff = new Date(Date.now() - days * DAY_MS);
      const finishedStatuses = [JobStatus.COMPLETED, JobStatus.FAILED, JobStatus.CANCELLED];

      const [metrics, disks, inventories, executions, jobs, audits] =
        await this.prisma.$transaction([
          this.prisma.metricSnapshot.deleteMany({ where: { createdAt: { lt: cutoff } } }),
          this.prisma.diskSnapshot.deleteMany({ where: { createdAt: { lt: cutoff } } }),
          this.prisma.aptInventory.deleteMany({ where: { collectedAt: { lt: cutoff } } }),
          this.prisma.jobExecution.deleteMany({
            where: {
              createdAt: { lt: cutoff },
              job: { status: { in: finishedStatuses } },
            },
          }),
          this.prisma.job.deleteMany({
            where: {
              createdAt: { lt: cutoff },
              status: { in: finishedStatuses },
            },
          }),
          this.prisma.auditEvent.deleteMany({ where: { createdAt: { lt: cutoff } } }),
        ]);

      const details = {
        days,
        cutoff: cutoff.toISOString(),
        metricSnapshots: metrics.count,
        diskSnapshots: disks.count,
        aptInventories: inventories.count,
        jobExecutions: executions.count,
        jobs: jobs.count,
        auditEvents: audits.count,
      };

      await this.auditService.record({
        action: 'RETENTION_CLEANUP',
        details,
      });

      this.logger.log(`Retenção concluída: ${JSON.stringify(details)}`);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Falha na retenção de dados: ${message}`);
    } finally {
      this.running = false;
    }
  }
}
