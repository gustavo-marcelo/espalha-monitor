import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ServerStatus } from '@prisma/client';
import { SshConnectionError } from '../ssh/ssh.service';
import { ServersService } from './servers.service';

describe('ServersService', () => {
  const prisma = {
    managedServer: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const auditService = {
    record: jest.fn(),
  };

  const sshService = {
    testConnection: jest.fn(),
  };

  const service = new ServersService(prisma as never, auditService as never, sshService as never);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('retorna 404 quando o servidor não existe', async () => {
    prisma.managedServer.findUnique.mockResolvedValue(null);

    await expect(service.findOne('3f7a9c21-6d5e-49b8-9f0a-1c2d3e4f5a6b')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('desativa servidor sem apagar o registro e audita a ação', async () => {
    prisma.managedServer.findUnique.mockResolvedValue({ id: 'server-1' });
    prisma.managedServer.update.mockResolvedValue({
      id: 'server-1',
      enabled: false,
      status: ServerStatus.MAINTENANCE,
    });

    const result = await service.deactivate('server-1', 'actor-1');

    expect(prisma.managedServer.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'server-1' },
        data: {
          enabled: false,
          status: ServerStatus.MAINTENANCE,
        },
      }),
    );
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'actor-1',
        serverId: 'server-1',
        action: 'SERVER_DEACTIVATED',
      }),
    );
    expect(result.enabled).toBe(false);
  });

  it('marca o servidor como online após conexão SSH válida', async () => {
    prisma.managedServer.findUnique.mockResolvedValue({
      id: 'server-1',
      name: 'web-01',
      address: '10.0.0.10',
      sshPort: 22,
      sshUsername: 'servermanager',
      hostname: null,
      identity: {
        privateKeyRef: 'web-01.key',
        publicKeyFingerprint: 'aa'.repeat(32),
      },
    });
    prisma.managedServer.update.mockResolvedValue({});
    sshService.testConnection.mockResolvedValue({
      success: true,
      hostname: 'web-01',
      fingerprint: 'aa'.repeat(32),
      latencyMs: 42,
    });

    const result = await service.testConnection('server-1', 'actor-1');

    expect(prisma.managedServer.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: ServerStatus.ONLINE,
          hostname: 'web-01',
        }),
      }),
    );
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SERVER_CONNECTION_OK' }),
    );
    expect(result.hostname).toBe('web-01');
  });

  it('rejeita conexão com fingerprint divergente e marca offline', async () => {
    prisma.managedServer.findUnique.mockResolvedValue({
      id: 'server-1',
      name: 'web-01',
      address: '10.0.0.10',
      sshPort: 22,
      sshUsername: 'servermanager',
      hostname: 'web-01',
      identity: {
        privateKeyRef: 'web-01.key',
        publicKeyFingerprint: 'aa'.repeat(32),
      },
    });
    prisma.managedServer.update.mockResolvedValue({});
    sshService.testConnection.mockRejectedValue(
      new SshConnectionError('Fingerprint do servidor não confere', 'FINGERPRINT_MISMATCH'),
    );

    await expect(service.testConnection('server-1', 'actor-1')).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(prisma.managedServer.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: ServerStatus.OFFLINE,
        }),
      }),
    );
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'SERVER_CONNECTION_FAILED',
        details: expect.objectContaining({ code: 'FINGERPRINT_MISMATCH' }),
      }),
    );
  });
});
