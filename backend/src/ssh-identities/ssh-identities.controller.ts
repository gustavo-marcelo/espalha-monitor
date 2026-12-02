import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateSshIdentityDto } from './dto/create-ssh-identity.dto';
import { UpdateSshIdentityDto } from './dto/update-ssh-identity.dto';
import { SshIdentitiesService } from './ssh-identities.service';

@Controller('ssh-identities')
export class SshIdentitiesController {
  constructor(private readonly sshIdentitiesService: SshIdentitiesService) {}

  @Get()
  @Roles(UserRole.ADMIN, UserRole.OPERATOR)
  findAll() {
    return this.sshIdentitiesService.findAll();
  }

  @Post()
  @Roles(UserRole.ADMIN)
  create(@Body() dto: CreateSshIdentityDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.sshIdentitiesService.create(dto, actor.id);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSshIdentityDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.sshIdentitiesService.update(id, dto, actor.id);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.sshIdentitiesService.remove(id, actor.id);
  }
}
