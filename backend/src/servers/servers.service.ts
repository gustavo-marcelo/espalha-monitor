import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ServerStatus } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { SshService, SshConnectionError, SshTestResult } from '../ssh/ssh.service';
import { CreateServerDto } from './dto/create-server.dto';
import { ServerQueryDto } from './dto/server-query.dto';
import { UpdateServerDto } from './dto/update-server.dto';

const SERVER_SELECT = {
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
      remoteUsername: true,
      publicKeyFingerprint: true,
    },
  },
} satisfies Prisma.ManagedServerSelect;

const SSH_TARGET_SELECT = {
  id: true,
  name: true,
  address: true,
  sshPort: true,
  sshUsername: true,
  hostname: true,
  identity: {
    select: {
      publicKeyFingerprint: true,
      privateKeyRef: true,
    },
  },
} satisfies Prisma.ManagedServerSelect;

type ServerWithSshTarget = Prisma.ManagedServerGetPayload<{ select: typeof SSH_TARGET_SELECT }>;

@Injectable()
export class ServersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly sshService: SshService,
  ) {}

  async findAll(query: ServerQueryDto) {
    const where: Prisma.ManagedServerWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.groupId ? { groupId: query.groupId } : {}),
      ...(query.enabled !== undefined ? { enabled: query.enabled } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { address: { contains: query.search, mode: 'insensitive' } },
              { hostname: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.managedServer.findMany({
        where,
        orderBy: [{ name: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        select: SERVER_SELECT,
      }),
      this.prisma.managedServer.count({ where }),
    ]);

    return {
      items,
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  async findOne(serverId: string) {
    const server = await this.prisma.managedServer.findUnique({
      where: { id: serverId },
      select: SERVER_SELECT,
    });

    if (!server) {
      throw new NotFoundException('Servidor não encontrado');
    }

    return server;
  }

  async create(dto: CreateServerDto, actorId: string) {
    await this.assertRelationsExist(dto.identityId, dto.groupId);

    try {
      const server = await this.prisma.managedServer.create({
        data: {
          name: dto.name,
          address: dto.address,
          sshPort: dto.sshPort,
          sshUsername: dto.sshUsername,
          identityId: dto.identityId,
          groupId: dto.groupId,
          hostname: dto.hostname,
          enabled: dto.enabled,
        },
        select: SERVER_SELECT,
      });

      await this.auditService.record({
        actorId,
        serverId: server.id,
        action: 'SERVER_CREATED',
        details: {
          name: server.name,
          address: server.address,
          sshPort: server.sshPort,
        },
      });

      return server;
    } catch (error: unknown) {
      this.rethrowKnownError(error);
    }
  }

  async update(serverId: string, dto: UpdateServerDto, actorId: string) {
    await this.getServerOrThrow(serverId);

    if (dto.identityId) {
      await this.assertRelationsExist(dto.identityId, undefined);
    }

    if (dto.groupId) {
      await this.assertRelationsExist(undefined, dto.groupId);
    }

    const data: Prisma.ManagedServerUncheckedUpdateInput = {
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.address !== undefined ? { address: dto.address } : {}),
      ...(dto.sshPort !== undefined ? { sshPort: dto.sshPort } : {}),
      ...(dto.sshUsername !== undefined ? { sshUsername: dto.sshUsername } : {}),
      ...(dto.identityId !== undefined ? { identityId: dto.identityId } : {}),
      ...(dto.groupId !== undefined ? { groupId: dto.groupId } : {}),
      ...(dto.hostname !== undefined ? { hostname: dto.hostname } : {}),
      ...(dto.distribution !== undefined ? { distribution: dto.distribution } : {}),
      ...(dto.distributionVersion !== undefined
        ? { distributionVersion: dto.distributionVersion }
        : {}),
      ...(dto.kernelVersion !== undefined ? { kernelVersion: dto.kernelVersion } : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
      ...(dto.enabled !== undefined ? { enabled: dto.enabled } : {}),
    };

    try {
      const server = await this.prisma.managedServer.update({
        where: { id: serverId },
        data,
        select: SERVER_SELECT,
      });

      await this.auditService.record({
        actorId,
        serverId: server.id,
        action: 'SERVER_UPDATED',
        details: {
          changedFields: Object.keys(dto),
        },
      });

      return server;
    } catch (error: unknown) {
      this.rethrowKnownError(error);
    }
  }

  async deactivate(serverId: string, actorId: string) {
    await this.getServerOrThrow(serverId);

    const server = await this.prisma.managedServer.update({
      where: { id: serverId },
      data: {
        enabled: false,
        status: ServerStatus.MAINTENANCE,
      },
      select: SERVER_SELECT,
    });

    await this.auditService.record({
      actorId,
      serverId: server.id,
      action: 'SERVER_DEACTIVATED',
    });

    return server;
  }

  async testConnection(serverId: string, actorId: string): Promise<SshTestResult> {
    const server = await this.prisma.managedServer.findUnique({
      where: { id: serverId },
      select: SSH_TARGET_SELECT,
    });

    if (!server) {
      throw new NotFoundException('Servidor não encontrado');
    }

    try {
      const result = await this.sshService.testConnection(this.toSshTarget(server));

      await this.prisma.managedServer.update({
        where: { id: server.id },
        data: {
          status: ServerStatus.ONLINE,
          lastSeenAt: new Date(),
          lastCheckAt: new Date(),
          ...(server.hostname ? {} : { hostname: result.hostname }),
        },
      });

      await this.auditService.record({
        actorId,
        serverId: server.id,
        action: 'SERVER_CONNECTION_OK',
        details: {
          hostname: result.hostname,
          latencyMs: result.latencyMs,
        },
      });

      return result;
    } catch (error: unknown) {
      await this.prisma.managedServer.update({
        where: { id: server.id },
        data: {
          status: ServerStatus.OFFLINE,
          lastCheckAt: new Date(),
        },
      });

      const sshError =
        error instanceof SshConnectionError
          ? error
          : new SshConnectionError(
              error instanceof Error ? error.message : 'Falha inesperada ao conectar via SSH',
              'CONNECTION',
            );

      await this.auditService.record({
        actorId,
        serverId: server.id,
        action: 'SERVER_CONNECTION_FAILED',
        details: {
          code: sshError.code,
          message: sshError.message,
        },
      });

      throw new BadRequestException({
        code: sshError.code,
        message: sshError.message,
      });
    }
  }

  private toSshTarget(server: ServerWithSshTarget) {
    return {
      address: server.address,
      port: server.sshPort,
      username: server.sshUsername,
      privateKeyRef: server.identity.privateKeyRef,
      expectedFingerprint: server.identity.publicKeyFingerprint,
    };
  }

  private async getServerOrThrow(serverId: string) {
    const server = await this.prisma.managedServer.findUnique({
      where: { id: serverId },
      select: { id: true },
    });

    if (!server) {
      throw new NotFoundException('Servidor não encontrado');
    }

    return server;
  }

  private async assertRelationsExist(identityId?: string, groupId?: string): Promise<void> {
    if (identityId) {
      const identity = await this.prisma.sshIdentity.findUnique({
        where: { id: identityId },
        select: { id: true },
      });

      if (!identity) {
        throw new ConflictException('Identidade SSH não encontrada');
      }
    }

    if (groupId) {
      const group = await this.prisma.serverGroup.findUnique({
        where: { id: groupId },
        select: { id: true },
      });

      if (!group) {
        throw new ConflictException('Grupo de servidores não encontrado');
      }
    }
  }

  private rethrowKnownError(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        throw new ConflictException('Já existe um servidor com este nome ou endereço/porta');
      }

      if (error.code === 'P2003') {
        throw new ConflictException('Grupo ou identidade SSH inválidos');
      }
    }

    throw error;
  }
}
