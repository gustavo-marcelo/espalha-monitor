import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { verifyPassword } from '../common/security/password';
import { LoginDto } from './dto/login.dto';
import { AuthenticatedUser, JwtPayload } from './interfaces/authenticated-user.interface';
import { AuditService } from '../audit/audit.service';

interface LoginContext {
  ip?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly auditService: AuditService,
  ) {}

  async login(
    dto: LoginDto,
    context: LoginContext,
  ): Promise<{
    accessToken: string;
    user: AuthenticatedUser;
  }> {
    const user = await this.prisma.appUser.findUnique({
      where: { email: dto.email },
    });

    if (!user || !user.enabled) {
      throw new UnauthorizedException('Credenciais inválidas');
    }

    const passwordMatches = await verifyPassword(dto.password, user.passwordHash);

    if (!passwordMatches) {
      throw new UnauthorizedException('Credenciais inválidas');
    }

    const authenticatedUser: AuthenticatedUser = {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
    };

    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };

    const accessToken = await this.jwtService.signAsync(payload);

    await this.auditService.record({
      actorId: user.id,
      action: 'AUTH_LOGIN',
      details: {
        ip: context.ip ?? null,
      },
    });

    return {
      accessToken,
      user: authenticatedUser,
    };
  }

  async logout(userId: string): Promise<void> {
    await this.auditService.record({
      actorId: userId,
      action: 'AUTH_LOGOUT',
    });
  }

  async findAuthenticatedUser(userId: string): Promise<AuthenticatedUser> {
    const user = await this.prisma.appUser.findUnique({
      where: { id: userId },
    });

    if (!user || !user.enabled) {
      throw new UnauthorizedException('Sessão inválida');
    }

    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
    };
  }
}
