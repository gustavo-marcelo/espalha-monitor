import { ConflictException, NotFoundException } from '@nestjs/common';
import { JobStatus, JobType, UserRole } from '@prisma/client';
import { JobsService } from './jobs.service';

describe('JobsService', () => {
  const prisma = {
    managedServer: {
      findUnique: jest.fn(),
    },
    job: {
      create: jest.fn(),
      update: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
    jobExecution: {
      create: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const auditService = {
    record: jest.fn(),
  };

  const service = new JobsService(prisma as never, auditService as never);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('recusa job para servidor inexistente', async () => {
    prisma.managedServer.findUnique.mockResolvedValue(null);

    await expect(
      service.create(
        '3f7a9c21-6d5e-49b8-9f0a-1c2d3e4f5a6b',
        JobType.METRICS_SNAPSHOT,
        {},
        'actor',
        UserRole.OPERATOR,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('recusa job para servidor desativado', async () => {
    prisma.managedServer.findUnique.mockResolvedValue({
      id: 'server-1',
      name: 'web-01',
      enabled: false,
      status: 'MAINTENANCE',
    });

    await expect(
      service.create('server-1', JobType.METRICS_SNAPSHOT, {}, 'actor', UserRole.OPERATOR),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('cria job pendente e registra auditoria', async () => {
    prisma.managedServer.findUnique.mockResolvedValue({
      id: 'server-1',
      name: 'web-01',
      enabled: true,
      status: 'ONLINE',
    });
    prisma.job.create.mockResolvedValue({ id: 'job-1', status: JobStatus.PENDING });

    const job = await service.create(
      'server-1',
      JobType.METRICS_SNAPSHOT,
      {},
      'actor',
      UserRole.OPERATOR,
    );

    expect(job.id).toBe('job-1');
    expect(prisma.job.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          serverId: 'server-1',
          type: JobType.METRICS_SNAPSHOT,
          status: JobStatus.PENDING,
          requiresApproval: false,
        }),
      }),
    );
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'JOB_METRICS_SNAPSHOT', serverId: 'server-1' }),
    );
  });

  it('exige aprovação para operação crítica solicitada por OPERATOR', async () => {
    prisma.managedServer.findUnique.mockResolvedValue({
      id: 'server-1',
      name: 'web-01',
      enabled: true,
      status: 'ONLINE',
    });
    prisma.job.findFirst.mockResolvedValue(null);
    prisma.job.create.mockResolvedValue({
      id: 'job-1',
      status: JobStatus.PENDING,
      requiresApproval: true,
    });

    await service.create('server-1', JobType.APT_UPGRADE, {}, 'operator-1', UserRole.OPERATOR);

    expect(prisma.job.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          requiresApproval: true,
          approvedAt: null,
          approvedById: null,
        }),
      }),
    );
  });

  it('autoaprova operação crítica solicitada por ADMIN', async () => {
    prisma.managedServer.findUnique.mockResolvedValue({
      id: 'server-1',
      name: 'web-01',
      enabled: true,
      status: 'ONLINE',
    });
    prisma.job.findFirst.mockResolvedValue(null);
    prisma.job.create.mockResolvedValue({ id: 'job-1', requiresApproval: false });

    await service.create('server-1', JobType.REBOOT, {}, 'admin-1', UserRole.ADMIN);

    expect(prisma.job.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          requiresApproval: false,
          approvedById: 'admin-1',
          approvedAt: expect.any(Date),
        }),
      }),
    );
  });

  it('bloqueia operação crítica quando já existe job ativo no servidor', async () => {
    prisma.managedServer.findUnique.mockResolvedValue({
      id: 'server-1',
      name: 'web-01',
      enabled: true,
      status: 'ONLINE',
    });
    prisma.job.findFirst.mockResolvedValue({ id: 'active-1', type: JobType.REBOOT });

    await expect(
      service.create('server-1', JobType.APT_UPGRADE, {}, 'operator-1', UserRole.OPERATOR),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.job.create).not.toHaveBeenCalled();
  });

  it('aprova job pendente que exige aprovação', async () => {
    prisma.job.findUnique.mockResolvedValue({
      id: 'job-1',
      serverId: 'server-1',
      type: JobType.REBOOT,
      status: JobStatus.PENDING,
      requiresApproval: true,
      approvedAt: null,
    });
    prisma.job.update.mockResolvedValue({ id: 'job-1', approvedAt: new Date() });

    const job = await service.approve('job-1', 'admin-1');

    expect(job.id).toBe('job-1');
    expect(prisma.job.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'job-1' },
        data: expect.objectContaining({ approvedById: 'admin-1' }),
      }),
    );
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'JOB_APPROVED', actorId: 'admin-1' }),
    );
  });

  it('não aprova job que não exige aprovação', async () => {
    prisma.job.findUnique.mockResolvedValue({
      id: 'job-1',
      serverId: 'server-1',
      type: JobType.METRICS_SNAPSHOT,
      status: JobStatus.PENDING,
      requiresApproval: false,
      approvedAt: null,
    });

    await expect(service.approve('job-1', 'admin-1')).rejects.toBeInstanceOf(ConflictException);
  });

  it('não cancela job em execução', async () => {
    prisma.job.findUnique.mockResolvedValue({
      id: 'job-1',
      serverId: 'server-1',
      type: JobType.APT_UPGRADE,
      status: JobStatus.RUNNING,
    });

    await expect(service.cancel('job-1', 'operator-1')).rejects.toBeInstanceOf(ConflictException);
  });

  it('cancela job pendente e audita', async () => {
    prisma.job.findUnique.mockResolvedValue({
      id: 'job-1',
      serverId: 'server-1',
      type: JobType.APT_UPGRADE,
      status: JobStatus.PENDING,
    });
    prisma.job.update.mockResolvedValue({ id: 'job-1', status: JobStatus.CANCELLED });

    const job = await service.cancel('job-1', 'operator-1');

    expect(job.status).toBe(JobStatus.CANCELLED);
    expect(prisma.job.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: JobStatus.CANCELLED }),
      }),
    );
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'JOB_CANCELLED' }),
    );
  });

  it('não reivindica job quando não há pendentes', async () => {
    prisma.$transaction.mockImplementation(async (callback: (tx: unknown) => unknown) =>
      callback({ $queryRaw: jest.fn().mockResolvedValue([]) }),
    );

    await expect(service.claimNextJob()).resolves.toBeNull();
  });

  it('reivindica o próximo job pendente dentro da transação', async () => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'job-1' }]),
      job: {
        update: jest.fn().mockResolvedValue({ id: 'job-1', status: JobStatus.RUNNING }),
      },
    };
    prisma.$transaction.mockImplementation(async (callback: (t: unknown) => unknown) =>
      callback(tx),
    );

    const job = await service.claimNextJob();

    expect(job?.id).toBe('job-1');
    expect(tx.job.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'job-1' },
        data: expect.objectContaining({ status: JobStatus.RUNNING }),
      }),
    );
  });

  it('registra execução com erro e tentativa ao falhar o job', async () => {
    prisma.job.update.mockResolvedValue({ id: 'job-1', status: JobStatus.FAILED });
    prisma.jobExecution.create.mockResolvedValue({ id: 'exec-1' });
    prisma.$transaction.mockResolvedValue([
      { id: 'job-1', status: JobStatus.FAILED },
      { id: 'exec-1' },
    ]);

    const job = await service.fail('job-1', 'Falha de conexão');

    expect(job.id).toBe('job-1');
    expect(prisma.jobExecution.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          job: { connect: { id: 'job-1' } },
          attempt: 1,
          stderr: 'Falha de conexão',
        }),
      }),
    );
  });
});
