import { RetentionService } from './retention.service';

describe('RetentionService', () => {
  const prisma = {
    metricSnapshot: { deleteMany: jest.fn() },
    diskSnapshot: { deleteMany: jest.fn() },
    aptInventory: { deleteMany: jest.fn() },
    jobExecution: { deleteMany: jest.fn() },
    job: { deleteMany: jest.fn() },
    auditEvent: { deleteMany: jest.fn() },
    $transaction: jest.fn(),
  };

  const auditService = {
    record: jest.fn(),
  };

  const configService = {
    get: jest.fn((_key: string, fallback: number) => fallback),
  };

  const service = new RetentionService(
    prisma as never,
    auditService as never,
    configService as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('remove dados antigos e registra o resultado na auditoria', async () => {
    prisma.$transaction.mockResolvedValue([
      { count: 1 },
      { count: 2 },
      { count: 3 },
      { count: 4 },
      { count: 5 },
      { count: 6 },
    ]);

    await service.cleanup();

    expect(prisma.metricSnapshot.deleteMany).toHaveBeenCalled();
    expect(prisma.diskSnapshot.deleteMany).toHaveBeenCalled();
    expect(prisma.aptInventory.deleteMany).toHaveBeenCalled();
    expect(prisma.jobExecution.deleteMany).toHaveBeenCalled();
    expect(prisma.job.deleteMany).toHaveBeenCalled();
    expect(prisma.auditEvent.deleteMany).toHaveBeenCalled();
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'RETENTION_CLEANUP',
        details: expect.objectContaining({
          metricSnapshots: 1,
          diskSnapshots: 2,
          aptInventories: 3,
          jobExecutions: 4,
          jobs: 5,
          auditEvents: 6,
        }),
      }),
    );
  });
});
