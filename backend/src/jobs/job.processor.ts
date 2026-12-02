import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { JobType, ServerStatus } from '@prisma/client';
import { JobsService, ClaimedJob } from './jobs.service';
import { SshService } from '../ssh/ssh.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { parseDisk, parseMetrics } from './parsers';
import { parseAptList } from '../updates/apt.parser';
import { parseCpuCores, parseOsRelease } from './system.parser';
import { stringifyJson } from '../common/json';

const POLL_INTERVAL_MS = 10_000;

function toSshTarget(server: ClaimedJob['server']) {
  return {
    address: server.address,
    port: server.sshPort,
    username: server.sshUsername,
    privateKeyRef: server.identity.privateKeyRef,
    expectedFingerprint: server.identity.publicKeyFingerprint,
  };
}

@Injectable()
export class JobProcessor {
  private readonly logger = new Logger(JobProcessor.name);
  private processing = false;

  constructor(
    private readonly jobsService: JobsService,
    private readonly sshService: SshService,
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  @Interval(POLL_INTERVAL_MS)
  async processLoop(): Promise<void> {
    if (this.processing) {
      return;
    }

    this.processing = true;

    try {
      const job = await this.jobsService.claimNextJob();

      if (!job) {
        return;
      }

      this.logger.log(`Processando job ${job.id} (${job.type}) servidor ${job.serverId}`);

      try {
        switch (job.type) {
          case JobType.CONNECTION_TEST:
            await this.runConnectionTest(job);
            break;
          case JobType.METRICS_SNAPSHOT:
            await this.runMetricsSnapshot(job);
            break;
          case JobType.DISK_SNAPSHOT:
            await this.runDiskSnapshot(job);
            break;
          case JobType.APT_REFRESH:
            await this.runAptRefresh(job);
            break;
          case JobType.APT_UPGRADE:
            await this.runAptUpgrade(job);
            break;
          case JobType.REBOOT:
            await this.runReboot(job);
            break;
          default:
            throw new Error(`Tipo de job não suportado: ${job.type}`);
        }
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.error(`Job ${job.id} falhou: ${message}`);
        await this.jobsService.fail(job.id, message);
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Falha no ciclo do processador de jobs: ${message}`);
    } finally {
      this.processing = false;
    }
  }

  private async runConnectionTest(job: ClaimedJob): Promise<void> {
    const server = job.server;

    const result = await this.sshService.testConnection(toSshTarget(server));

    await this.prisma.managedServer.update({
      where: { id: server.id },
      data: {
        status: ServerStatus.ONLINE,
        lastSeenAt: new Date(),
        lastCheckAt: new Date(),
        ...(server.hostname ? {} : { hostname: result.hostname }),
      },
    });

    await this.jobsService.complete(job.id, {
      job: { connect: { id: job.id } },
      startedAt: new Date(),
      finishedAt: new Date(),
      exitCode: 0,
      stdout: result.hostname,
      stderr: null,
    });

    await this.auditService.record({
      actorId: undefined,
      serverId: server.id,
      action: 'JOB_CONNECTION_TEST_OK',
      details: {
        hostname: result.hostname,
        latencyMs: result.latencyMs,
      },
    });
  }

  private async runMetricsSnapshot(job: ClaimedJob): Promise<void> {
    const server = job.server;

    const hostnameResult = await this.sshService.execute(toSshTarget(server), 'HOSTNAME');
    const osRelease = await this.sshService.execute(toSshTarget(server), 'OS_RELEASE');
    const kernel = await this.sshService.execute(toSshTarget(server), 'KERNEL');
    const cpu = await this.sshService.execute(toSshTarget(server), 'CPU');
    const load = await this.sshService.execute(toSshTarget(server), 'LOADAVG');
    const memory = await this.sshService.execute(toSshTarget(server), 'MEMORY');
    const uptime = await this.sshService.execute(toSshTarget(server), 'UPTIME');
    const disk = await this.sshService.execute(toSshTarget(server), 'DISK');

    const metrics = parseMetrics(load.stdout, memory.stdout, uptime.stdout);
    const cpuCores = parseCpuCores(cpu.stdout);
    const system = parseOsRelease(osRelease.stdout);
    const kernelVersion = kernel.stdout.trim().split('\n')[0] ?? '';
    const hostname = hostnameResult.stdout.trim().split('\n')[0] || null;
    const disks = parseDisk(disk.stdout);

    await this.prisma.metricSnapshot.create({
      data: {
        serverId: server.id,
        cpuCores,
        ...metrics,
      },
    });

    for (const diskRow of disks) {
      await this.prisma.diskSnapshot.create({
        data: {
          serverId: server.id,
          ...diskRow,
        },
      });
    }

    await this.prisma.managedServer.update({
      where: { id: server.id },
      data: {
        status: ServerStatus.ONLINE,
        lastSeenAt: new Date(),
        lastCheckAt: new Date(),
        ...(server.hostname || !hostname ? {} : { hostname }),
        ...(system.distribution ? { distribution: system.distribution } : {}),
        ...(system.distributionVersion ? { distributionVersion: system.distributionVersion } : {}),
        ...(kernelVersion ? { kernelVersion } : {}),
      },
    });

    await this.jobsService.complete(job.id, {
      job: { connect: { id: job.id } },
      startedAt: new Date(),
      finishedAt: new Date(),
      exitCode: 0,
      stdout: stringifyJson({
        metrics: { ...metrics, cpuCores },
        system: { hostname, ...system, kernelVersion },
        disks,
      }),
      stderr: null,
    });

    await this.auditService.record({
      actorId: undefined,
      serverId: server.id,
      action: 'JOB_METRICS_SNAPSHOT_OK',
      details: {
        cpuLoad1: metrics.cpuLoad1,
        cpuCores,
        memoryAvailable: metrics.memoryAvailable?.toString(),
        diskCount: disks.length,
        distribution: system.distribution,
        distributionVersion: system.distributionVersion,
        kernelVersion,
      },
    });
  }

  private async runDiskSnapshot(job: ClaimedJob): Promise<void> {
    const server = job.server;

    const result = await this.sshService.execute(toSshTarget(server), 'DISK');
    const disks = parseDisk(result.stdout);

    for (const diskRow of disks) {
      await this.prisma.diskSnapshot.create({
        data: {
          serverId: server.id,
          ...diskRow,
        },
      });
    }

    await this.prisma.managedServer.update({
      where: { id: server.id },
      data: {
        status: ServerStatus.ONLINE,
        lastCheckAt: new Date(),
      },
    });

    await this.jobsService.complete(job.id, {
      job: { connect: { id: job.id } },
      startedAt: new Date(),
      finishedAt: new Date(),
      exitCode: 0,
      stdout: stringifyJson({ disks }),
      stderr: null,
    });
  }

  private async runAptRefresh(job: ClaimedJob): Promise<void> {
    const server = job.server;

    const refresh = await this.sshService.execute(toSshTarget(server), 'APT_REFRESH');

    if (refresh.exitCode !== 0) {
      throw new Error(
        `apt-get update retornou ${refresh.exitCode ?? 'sem código'}: ${
          refresh.stderr.trim() || 'sem detalhes'
        }`,
      );
    }

    const upgradable = await this.sshService.execute(toSshTarget(server), 'APT_UPGRADABLE');

    if (upgradable.exitCode !== 0) {
      throw new Error(
        `apt list --upgradable retornou ${upgradable.exitCode ?? 'sem código'}: ${
          upgradable.stderr.trim() || 'sem detalhes'
        }`,
      );
    }

    const reboot = await this.sshService.execute(toSshTarget(server), 'REBOOT_REQUIRED');
    const packages = parseAptList(upgradable.stdout);
    const rebootRequired = reboot.exitCode === 0;
    const collectedAt = new Date();

    const inventory = await this.prisma.aptInventory.create({
      data: {
        serverId: server.id,
        jobId: job.id,
        collectedAt,
        packageCount: packages.length,
        securityCount: packages.filter((pkg) => pkg.isSecurity).length,
        rebootRequired,
        ...(packages.length
          ? {
              packages: {
                createMany: {
                  data: packages.map((pkg) => ({
                    serverId: server.id,
                    packageName: pkg.packageName,
                    currentVersion: pkg.currentVersion,
                    candidateVersion: pkg.candidateVersion,
                    origin: pkg.origin,
                    isSecurity: pkg.isSecurity,
                  })),
                },
              },
            }
          : {}),
      },
      select: {
        id: true,
        packageCount: true,
        securityCount: true,
        rebootRequired: true,
      },
    });

    await this.prisma.managedServer.update({
      where: { id: server.id },
      data: {
        status: ServerStatus.ONLINE,
        rebootRequired,
        lastSeenAt: new Date(),
        lastCheckAt: new Date(),
      },
    });

    await this.jobsService.complete(job.id, {
      job: { connect: { id: job.id } },
      startedAt: new Date(),
      finishedAt: new Date(),
      exitCode: refresh.exitCode ?? 0,
      stdout: stringifyJson({
        inventoryId: inventory.id,
        packageCount: inventory.packageCount,
        securityCount: inventory.securityCount,
        rebootRequired: inventory.rebootRequired,
      }),
      stderr: refresh.stderr || null,
    });

    await this.auditService.record({
      actorId: undefined,
      serverId: server.id,
      action: 'JOB_APT_REFRESH',
      details: {
        inventoryId: inventory.id,
        packageCount: inventory.packageCount,
        securityCount: inventory.securityCount,
        rebootRequired: inventory.rebootRequired,
        refreshExitCode: refresh.exitCode,
        upgradableExitCode: upgradable.exitCode,
      },
    });
  }

  private async runAptUpgrade(job: ClaimedJob): Promise<void> {
    const server = job.server;

    const result = await this.sshService.execute(toSshTarget(server), 'APT_UPGRADE');

    await this.prisma.managedServer.update({
      where: { id: server.id },
      data: {
        status: ServerStatus.ONLINE,
        lastCheckAt: new Date(),
      },
    });

    await this.jobsService.complete(job.id, {
      job: { connect: { id: job.id } },
      startedAt: new Date(),
      finishedAt: new Date(),
      exitCode: result.exitCode ?? null,
      stdout: result.stdout,
      stderr: result.stderr,
    });

    await this.auditService.record({
      actorId: undefined,
      serverId: server.id,
      action: 'JOB_APT_UPGRADE',
      details: {
        exitCode: result.exitCode,
        truncated: result.truncated,
      },
    });
  }

  private async runReboot(job: ClaimedJob): Promise<void> {
    const server = job.server;

    const result = await this.sshService.execute(toSshTarget(server), 'REBOOT');

    await this.prisma.managedServer.update({
      where: { id: server.id },
      data: {
        status: ServerStatus.MAINTENANCE,
        lastCheckAt: new Date(),
      },
    });

    await this.jobsService.complete(job.id, {
      job: { connect: { id: job.id } },
      startedAt: new Date(),
      finishedAt: new Date(),
      exitCode: result.exitCode ?? null,
      stdout: result.stdout,
      stderr: result.stderr,
    });

    await this.auditService.record({
      actorId: undefined,
      serverId: server.id,
      action: 'JOB_REBOOT',
      details: {
        exitCode: result.exitCode,
      },
    });
  }
}
