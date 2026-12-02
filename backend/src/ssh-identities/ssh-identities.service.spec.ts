import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { SshIdentitiesService } from './ssh-identities.service';

describe('SshIdentitiesService', () => {
  const prisma = {
    sshIdentity: {
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  const auditService = {
    record: jest.fn(),
  };

  const configService = {
    get: jest.fn().mockReturnValue('./secrets/ssh'),
  };

  const service = new SshIdentitiesService(
    prisma as never,
    auditService as never,
    configService as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('retorna 404 ao editar identidade inexistente', async () => {
    prisma.sshIdentity.findUnique.mockResolvedValue(null);

    await expect(service.update('identity-1', { name: 'nova' }, 'actor-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('edita o nome da identidade e audita a alteração', async () => {
    prisma.sshIdentity.findUnique.mockResolvedValue({ id: 'identity-1' });
    prisma.sshIdentity.update.mockResolvedValue({ id: 'identity-1', name: 'nova' });

    const identity = await service.update('identity-1', { name: 'nova' }, 'actor-1');

    expect(identity.name).toBe('nova');
    expect(prisma.sshIdentity.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'identity-1' },
        data: { name: 'nova' },
      }),
    );
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'actor-1',
        action: 'SSH_IDENTITY_UPDATED',
        details: expect.objectContaining({ identityId: 'identity-1' }),
      }),
    );
  });

  it('rejeita fingerprint inválido na edição', async () => {
    prisma.sshIdentity.findUnique.mockResolvedValue({ id: 'identity-1' });

    await expect(
      service.update('identity-1', { publicKeyFingerprint: 'invalido' }, 'actor-1'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('bloqueia exclusão de identidade em uso', async () => {
    prisma.sshIdentity.findUnique.mockResolvedValue({
      id: 'identity-1',
      name: 'prod',
      _count: { servers: 2 },
    });

    await expect(service.remove('identity-1', 'actor-1')).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.sshIdentity.delete).not.toHaveBeenCalled();
  });

  it('exclui identidade sem servidores e audita', async () => {
    prisma.sshIdentity.findUnique.mockResolvedValue({
      id: 'identity-1',
      name: 'antiga',
      _count: { servers: 0 },
    });
    prisma.sshIdentity.delete.mockResolvedValue({ id: 'identity-1' });

    await expect(service.remove('identity-1', 'actor-1')).resolves.toEqual({
      id: 'identity-1',
      deleted: true,
    });
    expect(prisma.sshIdentity.delete).toHaveBeenCalledWith({ where: { id: 'identity-1' } });
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SSH_IDENTITY_DELETED' }),
    );
  });

  it('retorna 404 ao excluir identidade inexistente', async () => {
    prisma.sshIdentity.findUnique.mockResolvedValue(null);

    await expect(service.remove('identity-1', 'actor-1')).rejects.toBeInstanceOf(NotFoundException);
  });
});
