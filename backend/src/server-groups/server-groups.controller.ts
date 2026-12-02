import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateServerGroupDto } from './dto/create-server-group.dto';
import { UpdateServerGroupDto } from './dto/update-server-group.dto';
import { ServerGroupsService } from './server-groups.service';

@Controller('server-groups')
export class ServerGroupsController {
  constructor(private readonly serverGroupsService: ServerGroupsService) {}

  @Get()
  findAll() {
    return this.serverGroupsService.findAll();
  }

  @Post()
  @Roles(UserRole.ADMIN)
  create(@Body() dto: CreateServerGroupDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.serverGroupsService.create(dto, actor.id);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateServerGroupDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.serverGroupsService.update(id, dto, actor.id);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.serverGroupsService.remove(id, actor.id);
  }
}
