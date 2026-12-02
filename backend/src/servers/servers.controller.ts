import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { UserRole, JobType } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateServerDto } from './dto/create-server.dto';
import { ServerQueryDto } from './dto/server-query.dto';
import { UpdateServerDto } from './dto/update-server.dto';
import { ServersService } from './servers.service';
import { JobsService } from '../jobs/jobs.service';
import { UpdatesService } from '../updates/updates.service';
import { UpdatesQueryDto } from '../updates/dto/updates-query.dto';

@Controller('servers')
export class ServersController {
  constructor(
    private readonly serversService: ServersService,
    private readonly jobsService: JobsService,
    private readonly updatesService: UpdatesService,
  ) {}

  @Get()
  findAll(@Query() query: ServerQueryDto) {
    return this.serversService.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.serversService.findOne(id);
  }

  @Post()
  @Roles(UserRole.ADMIN, UserRole.OPERATOR)
  create(@Body() dto: CreateServerDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.serversService.create(dto, actor.id);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.OPERATOR)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateServerDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.serversService.update(id, dto, actor.id);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  deactivate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.serversService.deactivate(id, actor.id);
  }

  @Post(':id/test-connection')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ADMIN, UserRole.OPERATOR)
  testConnection(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.serversService.testConnection(id, actor.id);
  }

  @Post(':id/jobs/metrics-snapshot')
  @Roles(UserRole.ADMIN, UserRole.OPERATOR)
  createMetricsSnapshot(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.jobsService.create(id, JobType.METRICS_SNAPSHOT, {}, actor.id, actor.role);
  }

  @Post(':id/jobs/disk-snapshot')
  @Roles(UserRole.ADMIN, UserRole.OPERATOR)
  createDiskSnapshot(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.jobsService.create(id, JobType.DISK_SNAPSHOT, {}, actor.id, actor.role);
  }

  @Post(':id/jobs/apt-refresh')
  @Roles(UserRole.ADMIN, UserRole.OPERATOR)
  createAptRefresh(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.jobsService.create(id, JobType.APT_REFRESH, {}, actor.id, actor.role);
  }

  @Post(':id/apt-refresh')
  @HttpCode(HttpStatus.ACCEPTED)
  @Roles(UserRole.ADMIN, UserRole.OPERATOR)
  refreshApt(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.jobsService.create(id, JobType.APT_REFRESH, {}, actor.id, actor.role);
  }

  @Get(':id/updates')
  getUpdates(@Param('id', ParseUUIDPipe) id: string, @Query() query: UpdatesQueryDto) {
    return this.updatesService.latestForServer(id, query);
  }

  @Post(':id/jobs/apt-upgrade')
  @Roles(UserRole.ADMIN, UserRole.OPERATOR)
  createAptUpgrade(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.jobsService.create(id, JobType.APT_UPGRADE, {}, actor.id, actor.role);
  }

  @Post(':id/jobs/reboot')
  @Roles(UserRole.ADMIN, UserRole.OPERATOR)
  createReboot(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.jobsService.create(id, JobType.REBOOT, {}, actor.id, actor.role);
  }
}
