import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { hashPassword } from '../common/security/password';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';

const PUBLIC_USER_SELECT = {
  id: true,
  email: true,
  displayName: true,
  role: true,
  enabled: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.AppUserSelect;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  findAll() {
    return this.prisma.appUser.findMany({
      orderBy: { createdAt: 'desc' },
      select: PUBLIC_USER_SELECT,
    });
  }

  async create(dto: CreateUserDto, actorId: string) {
    try {
      const user = await this.prisma.appUser.create({
        data: {
          email: dto.email,
          displayName: dto.displayName,
          passwordHash: await hashPassword(dto.password),
          role: dto.role,
        },
        select: PUBLIC_USER_SELECT,
      });

      await this.auditService.record({
        actorId,
        action: 'USER_CREATED',
        details: {
          userId: user.id,
          email: user.email,
          role: user.role,
        },
      });

      return user;
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Já existe um usuário com este e-mail');
      }

      throw error;
    }
  }

  async ensureExists(userId: string): Promise<void> {
    const exists = await this.prisma.appUser.findUnique({
      where: { id: userId },
      select: { id: true },
    });

    if (!exists) {
      throw new NotFoundException('Usuário não encontrado');
    }
  }
}
