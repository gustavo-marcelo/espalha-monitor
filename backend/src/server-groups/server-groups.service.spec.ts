import { ConflictException, NotFoundException } from '@nestjs/common';
import { ServerGroupsService } from './server-groups.service';

describe('ServerGroupsService', () => {
  const prisma = {
    serverGroup: {
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  const auditService = {
    record: jest.fn(),
  };

  const service = new ServerGroupsService(prisma as never, auditService as never);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('retorna 404 ao editar grupo inexistente', async () => {
    prisma.serverGroup.findUnique.mockResolvedValue(null);

    await expect(service.update('group-1', { name: 'novo' }, 'actor-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('edita o grupo e audita a alteração', async () => {
    prisma.serverGroup.findUnique.mockResolvedValue({ id: 'group-1' });
    prisma.serverGroup.update.mockResolvedValue({ id: 'group-1', name: 'novo' });

    const group = await service.update('group-1', { name: 'novo' }, 'actor-1');

    expect(group.name).toBe('novo');
    expect(prisma.serverGroup.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'group-1' },
        data: { name: 'novo' },
      }),
    );
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'SERVER_GROUP_UPDATED',
        details: expect.objectContaining({ groupId: 'group-1' }),
      }),
    );
  });

  it('converte nome duplicado em conflito', async () => {
    const { Prisma } = await import('@prisma/client');
    prisma.serverGroup.findUnique.mockResolvedValue({ id: 'group-1' });
    prisma.serverGroup.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicado', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );

    await expect(service.update('group-1', { name: 'novo' }, 'actor-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('retorna 404 ao excluir grupo inexistente', async () => {
    prisma.serverGroup.findUnique.mockResolvedValue(null);

    await expect(service.remove('group-1', 'actor-1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('exclui grupo e informa quantos servidores ficaram sem grupo', async () => {
    prisma.serverGroup.findUnique.mockResolvedValue({
      id: 'group-1',
      name: 'Produção',
      _count: { servers: 2 },
    });
    prisma.serverGroup.delete.mockResolvedValue({ id: 'group-1' });

    await expect(service.remove('group-1', 'actor-1')).resolves.toEqual({
      id: 'group-1',
      deleted: true,
      detachedServers: 2,
    });
    expect(prisma.serverGroup.delete).toHaveBeenCalledWith({ where: { id: 'group-1' } });
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'SERVER_GROUP_DELETED',
        details: expect.objectContaining({ detachedServers: 2 }),
      }),
    );
  });
});
