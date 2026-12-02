import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { JobType, ServerStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { JobsService } from './jobs.service';

const SCHEDULE_INTERVAL_MS = 5 * 60 * 1000;

@Injectable()
export class MetricsScheduler {
  private readonly logger = new Logger(MetricsScheduler.name);
  private running = false;

  constructor(
    private readonly jobsService: JobsService,
    private readonly prisma: PrismaService,
  ) {}

  @Interval(SCHEDULE_INTERVAL_MS)
  async enqueuePeriodicMetrics(): Promise<void> {
    if (this.running) {
      return;
    }

    this.running = true;

    try {
      const servers = await this.prisma.managedServer.findMany({
        where: {
          enabled: true,
          status: { not: ServerStatus.MAINTENANCE },
        },
        select: { id: true, name: true },
      });

      for (const server of servers) {
        const job = await this.jobsService.enqueueSystemJob(server.id, JobType.METRICS_SNAPSHOT);

        if (job) {
          this.logger.log(`Job periódico de métricas enfileirado para ${server.name}`);
        }
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Falha ao enfileirar métricas periódicas: ${message}`);
    } finally {
      this.running = false;
    }
  }
}
