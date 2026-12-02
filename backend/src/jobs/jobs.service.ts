import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, JobStatus, JobType, UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { JobQueryDto } from './dto/job-query.dto';

const CRITICAL_JOB_TYPES = new Set<JobType>([JobType.APT_UPGRADE, JobType.REBOOT]);

const JOB_EXECUTION_SELECT = {
  id: true,
  jobId: true,
  startedAt: true,
  finishedAt: true,
  exitCode: true,
  stdout: true,
  stderr: true,
  createdAt: true,
} satisfies Prisma.JobExecutionSelect;

const EXECUTIONS_INCLUDE = {
  orderBy: { startedAt: 'desc' },
  select: JOB_EXECUTION_SELECT,
} as const;

const JOB_SERVER_SELECT = {
  id: true,
  name: true,
  address: true,
  sshPort: true,
  sshUsername: true,
  hostname: true,
  distribution: true,
  distributionVersion: true,
  kernelVersion: true,
  status: true,
  enabled: true,
  rebootRequired: true,
  groupId: true,
  lastSeenAt: true,
  lastCheckAt: true,
  createdAt: true,
  updatedAt: true,
  group: {
    select: {
      id: true,
      name: true,
    },
  },
  identity: {
    select: {
      id: true,
      name: true,
      publicKeyFingerprint: true,
    },
  },
} satisfies Prisma.ManagedServerSelect;

const JOB_INCLUDE = {
  server: { select: JOB_SERVER_SELECT },
  executions: EXECUTIONS_INCLUDE,
} as const;

const JOB_CLAIM_INCLUDE = {
  server: {
    select: {
      id: true,
      name: true,
      address: true,
      sshPort: true,
      sshUsername: true,
      hostname: true,
      identity: {
        select: {
          privateKeyRef: true,
          publicKeyFingerprint: true,
        },
      },
    },
  },
  executions: EXECUTIONS_INCLUDE,
} as const;

export type JobWithRelations = Prisma.JobGetPayload<{ include: typeof JOB_INCLUDE }>;
export type ClaimedJob = Prisma.JobGetPayload<{ include: typeof JOB_CLAIM_INCLUDE }>;

@Injectable()
export class JobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(
    serverId: string,
    type: JobType,
    payload: Prisma.InputJsonValue,
    actorId: string,
    actorRole: UserRole,
  ) {
    const server = await this.prisma.managedServer.findUnique({
      where: { id: serverId },
      select: { id: true, name: true, enabled: true, status: true },
    });

    if (!server) {
      throw new NotFoundException('Servidor não encontrado');
    }

    if (!server.enabled) {
      throw new NotFoundException('Servidor desativado');
    }

    const critical = CRITICAL_JOB_TYPES.has(type);

    if (critical) {
      const active = await this.prisma.job.findFirst({
        where: {
          serverId,
          status: { in: [JobStatus.PENDING, JobStatus.RUNNING] },
        },
        select: { id: true, type: true },
      });

      if (active) {
        throw new ConflictException(
          `Já existe uma operação ativa neste servidor (${active.type}). Aguarde a conclusão antes de solicitar outra.`,
        );
      }
    }

    const requiresApproval = critical && actorRole !== UserRole.ADMIN;
    const approved = critical && !requiresApproval;

    const job = await this.prisma.job.create({
      data: {
        serverId,
        type,
        status: JobStatus.PENDING,
        payload,
        requiresApproval,
        approvedAt: approved ? new Date() : null,
        approvedById: approved ? actorId : null,
      },
      include: JOB_INCLUDE,
    });

    await this.auditService.record({
      actorId,
      serverId,
      action: `JOB_${type}`,
      details: {
        jobId: job.id,
        payload,
        requiresApproval,
      },
    });

    return job;
  }

  async findAll(query: JobQueryDto) {
    const where: Prisma.JobWhereInput = {
      ...(query.serverId ? { serverId: query.serverId } : {}),
      ...(query.type ? { type: query.type } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.awaitingApproval
        ? { requiresApproval: true, approvedAt: null, status: JobStatus.PENDING }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.job.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: JOB_INCLUDE,
      }),
      this.prisma.job.count({ where }),
    ]);

    return {
      items,
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  async findOne(jobId: string) {
    const job = await this.prisma.job.findUnique({
      where: { id: jobId },
      include: JOB_INCLUDE,
    });

    if (!job) {
      throw new NotFoundException('Job não encontrado');
    }

    return job;
  }

  async claimNextJob(): Promise<ClaimedJob | null> {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.$queryRaw<
        {
          id: string;
        }[]
      >`SELECT id FROM job WHERE status = 'PENDING'::"JobStatus" AND (requires_approval = false OR approved_at IS NOT NULL) ORDER BY created_at ASC FOR UPDATE SKIP LOCKED LIMIT 1`;

      if (!row.length) {
        return null;
      }

      return tx.job.update({
        where: { id: row[0].id },
        data: {
          status: JobStatus.RUNNING,
          startedAt: new Date(),
        },
        include: JOB_CLAIM_INCLUDE,
      });
    });
  }

  async complete(
    jobId: string,
    execution: Omit<Prisma.JobExecutionCreateInput, 'job'> & {
      job: { connect: { id: string } };
    },
  ) {
    const [job] = await this.prisma.$transaction([
      this.prisma.job.update({
        where: { id: jobId },
        data: {
          status: JobStatus.COMPLETED,
          finishedAt: new Date(),
        },
        include: JOB_INCLUDE,
      }),
      this.prisma.jobExecution.create({
        data: {
          ...execution,
          attempt: 1,
        },
        select: JOB_EXECUTION_SELECT,
      }),
    ]);

    return job;
  }

  async fail(jobId: string, error: string) {
    const [job] = await this.prisma.$transaction([
      this.prisma.job.update({
        where: { id: jobId },
        data: {
          status: JobStatus.FAILED,
          error,
          finishedAt: new Date(),
        },
        include: JOB_INCLUDE,
      }),
      this.prisma.jobExecution.create({
        data: {
          job: { connect: { id: jobId } },
          attempt: 1,
          startedAt: new Date(),
          finishedAt: new Date(),
          exitCode: null,
          stderr: error,
        },
        select: JOB_EXECUTION_SELECT,
      }),
    ]);

    return job;
  }

  async approve(jobId: string, actorId: string) {
    const job = await this.prisma.job.findUnique({
      where: { id: jobId },
      select: {
        id: true,
        serverId: true,
        type: true,
        status: true,
        requiresApproval: true,
        approvedAt: true,
      },
    });

    if (!job) {
      throw new NotFoundException('Job não encontrado');
    }

    if (job.status !== JobStatus.PENDING) {
      throw new ConflictException('Somente jobs pendentes podem ser aprovados');
    }

    if (!job.requiresApproval) {
      throw new ConflictException('Este job não requer aprovação');
    }

    if (job.approvedAt) {
      throw new ConflictException('Job já aprovado');
    }

    const approved = await this.prisma.job.update({
      where: { id: jobId },
      data: {
        approvedById: actorId,
        approvedAt: new Date(),
      },
      include: JOB_INCLUDE,
    });

    await this.auditService.record({
      actorId,
      serverId: job.serverId,
      action: 'JOB_APPROVED',
      details: {
        jobId: job.id,
        type: job.type,
      },
    });

    return approved;
  }

  async cancel(jobId: string, actorId: string) {
    const job = await this.prisma.job.findUnique({
      where: { id: jobId },
      select: { id: true, serverId: true, type: true, status: true },
    });

    if (!job) {
      throw new NotFoundException('Job não encontrado');
    }

    if (job.status === JobStatus.RUNNING) {
      throw new ConflictException('Job em execução não pode ser cancelado');
    }

    if (job.status !== JobStatus.PENDING) {
      throw new ConflictException('Somente jobs pendentes podem ser cancelados');
    }

    const cancelled = await this.prisma.job.update({
      where: { id: jobId },
      data: {
        status: JobStatus.CANCELLED,
        error: 'Cancelado pelo usuário',
        finishedAt: new Date(),
      },
      include: JOB_INCLUDE,
    });

    await this.auditService.record({
      actorId,
      serverId: job.serverId,
      action: 'JOB_CANCELLED',
      details: {
        jobId: job.id,
        type: job.type,
      },
    });

    return cancelled;
  }

  async serverMetrics(serverId: string, page: number, pageSize: number) {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.metricSnapshot.findMany({
        where: { serverId },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.metricSnapshot.count({ where: { serverId } }),
    ]);

    return { items, page, pageSize, total };
  }

  async serverDisks(serverId: string, page: number, pageSize: number) {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.diskSnapshot.findMany({
        where: { serverId },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.diskSnapshot.count({ where: { serverId } }),
    ]);

    return { items, page, pageSize, total };
  }

  async serverAptUpdates(serverId: string, page: number, pageSize: number) {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.aptUpdate.findMany({
        where: { serverId },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.aptUpdate.count({ where: { serverId } }),
    ]);

    return { items, page, pageSize, total };
  }

  async enqueueSystemJob(serverId: string, type: JobType): Promise<JobWithRelations | null> {
    const active = await this.prisma.job.findFirst({
      where: {
        serverId,
        type,
        status: { in: [JobStatus.PENDING, JobStatus.RUNNING] },
      },
      select: { id: true },
    });

    if (active) {
      return null;
    }

    return this.prisma.job.create({
      data: {
        serverId,
        type,
        status: JobStatus.PENDING,
        payload: {},
      },
      include: JOB_INCLUDE,
    });
  }
}
