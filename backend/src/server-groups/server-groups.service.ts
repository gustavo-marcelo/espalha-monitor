import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateServerGroupDto } from './dto/create-server-group.dto';
import { UpdateServerGroupDto } from './dto/update-server-group.dto';

@Injectable()
export class ServerGroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  findAll() {
    return this.prisma.serverGroup.findMany({
      orderBy: [{ priority: 'asc' }, { name: 'asc' }],
      include: {
        _count: {
          select: { servers: true },
        },
      },
    });
  }

  async create(dto: CreateServerGroupDto, actorId: string) {
    try {
      const group = await this.prisma.serverGroup.create({
        data: {
          name: dto.name,
          description: dto.description,
          priority: dto.priority,
        },
      });

      await this.auditService.record({
        actorId,
        action: 'SERVER_GROUP_CREATED',
        details: {
          groupId: group.id,
          name: group.name,
        },
      });

      return group;
    } catch (error: unknown) {
      this.rethrowKnownError(error);
    }
  }

  async update(groupId: string, dto: UpdateServerGroupDto, actorId: string) {
    await this.getGroupOrThrow(groupId);

    try {
      const group = await this.prisma.serverGroup.update({
        where: { id: groupId },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description?.trim() || null }
            : {}),
          ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
        },
      });

      await this.auditService.record({
        actorId,
        action: 'SERVER_GROUP_UPDATED',
        details: {
          groupId: group.id,
          name: group.name,
          changedFields: Object.keys(dto),
        },
      });

      return group;
    } catch (error: unknown) {
      this.rethrowKnownError(error);
    }
  }

  async remove(groupId: string, actorId: string) {
    const group = await this.prisma.serverGroup.findUnique({
      where: { id: groupId },
      select: {
        id: true,
        name: true,
        _count: {
          select: { servers: true },
        },
      },
    });

    if (!group) {
      throw new NotFoundException('Grupo de servidores não encontrado');
    }

    await this.prisma.serverGroup.delete({
      where: { id: groupId },
    });

    await this.auditService.record({
      actorId,
      action: 'SERVER_GROUP_DELETED',
      details: {
        groupId: group.id,
        name: group.name,
        detachedServers: group._count.servers,
      },
    });

    return {
      id: group.id,
      deleted: true,
      detachedServers: group._count.servers,
    };
  }

  async ensureExists(groupId: string): Promise<void> {
    const group = await this.prisma.serverGroup.findUnique({
      where: { id: groupId },
      select: { id: true },
    });

    if (!group) {
      throw new ConflictException('Grupo de servidores não encontrado');
    }
  }

  private async getGroupOrThrow(groupId: string): Promise<void> {
    const group = await this.prisma.serverGroup.findUnique({
      where: { id: groupId },
      select: { id: true },
    });

    if (!group) {
      throw new NotFoundException('Grupo de servidores não encontrado');
    }
  }

  private rethrowKnownError(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        throw new ConflictException('Já existe um grupo com este nome');
      }

      if (error.code === 'P2025') {
        throw new NotFoundException('Grupo de servidores não encontrado');
      }
    }

    throw error;
  }
}
