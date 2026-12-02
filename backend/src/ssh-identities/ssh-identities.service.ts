import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { access } from 'node:fs/promises';
import path from 'node:path';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { fingerprintToHex } from '../ssh/fingerprint';
import { CreateSshIdentityDto } from './dto/create-ssh-identity.dto';
import { UpdateSshIdentityDto } from './dto/update-ssh-identity.dto';

const IDENTITY_SELECT = {
  id: true,
  name: true,
  remoteUsername: true,
  privateKeyRef: true,
  publicKeyFingerprint: true,
  createdAt: true,
} satisfies Prisma.SshIdentitySelect;

@Injectable()
export class SshIdentitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly configService: ConfigService,
  ) {}

  findAll() {
    return this.prisma.sshIdentity.findMany({
      orderBy: { name: 'asc' },
      select: IDENTITY_SELECT,
    });
  }

  async create(dto: CreateSshIdentityDto, actorId: string) {
    const fingerprint = this.normalizeFingerprint(dto.publicKeyFingerprint);
    await this.assertPrivateKeyExists(dto.privateKeyRef);

    try {
      const identity = await this.prisma.sshIdentity.create({
        data: {
          name: dto.name,
          remoteUsername: dto.remoteUsername,
          privateKeyRef: dto.privateKeyRef,
          publicKeyFingerprint: fingerprint,
        },
        select: IDENTITY_SELECT,
      });

      await this.auditService.record({
        actorId,
        action: 'SSH_IDENTITY_CREATED',
        details: {
          identityId: identity.id,
          name: identity.name,
        },
      });

      return identity;
    } catch (error: unknown) {
      this.rethrowKnownError(error);
    }
  }

  async update(identityId: string, dto: UpdateSshIdentityDto, actorId: string) {
    await this.getIdentityOrThrow(identityId);

    const fingerprint = dto.publicKeyFingerprint
      ? this.normalizeFingerprint(dto.publicKeyFingerprint)
      : undefined;

    if (dto.privateKeyRef) {
      await this.assertPrivateKeyExists(dto.privateKeyRef);
    }

    try {
      const identity = await this.prisma.sshIdentity.update({
        where: { id: identityId },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.remoteUsername !== undefined ? { remoteUsername: dto.remoteUsername } : {}),
          ...(dto.privateKeyRef !== undefined ? { privateKeyRef: dto.privateKeyRef } : {}),
          ...(fingerprint ? { publicKeyFingerprint: fingerprint } : {}),
        },
        select: IDENTITY_SELECT,
      });

      await this.auditService.record({
        actorId,
        action: 'SSH_IDENTITY_UPDATED',
        details: {
          identityId: identity.id,
          name: identity.name,
          changedFields: Object.keys(dto),
        },
      });

      return identity;
    } catch (error: unknown) {
      this.rethrowKnownError(error);
    }
  }

  async remove(identityId: string, actorId: string) {
    const identity = await this.prisma.sshIdentity.findUnique({
      where: { id: identityId },
      select: {
        id: true,
        name: true,
        _count: {
          select: { servers: true },
        },
      },
    });

    if (!identity) {
      throw new NotFoundException('Identidade SSH não encontrada');
    }

    if (identity._count.servers > 0) {
      throw new ConflictException(
        `Identidade em uso por ${identity._count.servers} servidor(es). Reatribua os servidores antes de excluir.`,
      );
    }

    await this.prisma.sshIdentity.delete({
      where: { id: identityId },
    });

    await this.auditService.record({
      actorId,
      action: 'SSH_IDENTITY_DELETED',
      details: {
        identityId: identity.id,
        name: identity.name,
      },
    });

    return {
      id: identity.id,
      deleted: true,
    };
  }

  private async getIdentityOrThrow(identityId: string): Promise<void> {
    const identity = await this.prisma.sshIdentity.findUnique({
      where: { id: identityId },
      select: { id: true },
    });

    if (!identity) {
      throw new NotFoundException('Identidade SSH não encontrada');
    }
  }

  private normalizeFingerprint(fingerprint: string): string {
    try {
      return fingerprintToHex(fingerprint);
    } catch {
      throw new BadRequestException('Fingerprint SHA256 inválido');
    }
  }

  private async assertPrivateKeyExists(privateKeyRef: string): Promise<void> {
    const keyDirectory = path.resolve(
      this.configService.get<string>('SSH_KEY_DIR', './secrets/ssh'),
    );
    const keyPath = path.resolve(keyDirectory, privateKeyRef);

    if (keyPath !== keyDirectory && !keyPath.startsWith(`${keyDirectory}${path.sep}`)) {
      throw new BadRequestException('Referência de chave privada inválida');
    }

    try {
      await access(keyPath);
    } catch {
      throw new BadRequestException(
        `Chave privada não encontrada em ${path.relative(process.cwd(), keyPath)}`,
      );
    }
  }

  private rethrowKnownError(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        throw new ConflictException('Já existe uma identidade SSH com este nome');
      }

      if (error.code === 'P2003') {
        throw new ConflictException(
          'Identidade em uso por servidores. Reatribua os servidores antes de excluir.',
        );
      }

      if (error.code === 'P2025') {
        throw new NotFoundException('Identidade SSH não encontrada');
      }
    }

    throw error;
  }
}
