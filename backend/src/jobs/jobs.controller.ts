import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { JobsService } from './jobs.service';
import { JobQueryDto } from './dto/job-query.dto';
import { CreateJobDto } from './dto/create-job.dto';

@Controller('jobs')
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Post()
  @Roles(UserRole.ADMIN, UserRole.OPERATOR)
  create(@Body() dto: CreateJobDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.jobsService.create(dto.serverId, dto.type, {}, actor.id, actor.role);
  }

  @Get()
  findAll(@Query() query: JobQueryDto) {
    return this.jobsService.findAll(query);
  }

  @Get('servers/:serverId/metrics')
  @Roles(UserRole.ADMIN, UserRole.OPERATOR, UserRole.VIEWER)
  serverMetrics(@Param('serverId', ParseUUIDPipe) serverId: string, @Query() query: JobQueryDto) {
    return this.jobsService.serverMetrics(serverId, query.page, query.pageSize);
  }

  @Get('servers/:serverId/disks')
  @Roles(UserRole.ADMIN, UserRole.OPERATOR, UserRole.VIEWER)
  serverDisks(@Param('serverId', ParseUUIDPipe) serverId: string, @Query() query: JobQueryDto) {
    return this.jobsService.serverDisks(serverId, query.page, query.pageSize);
  }

  @Get('servers/:serverId/apt-updates')
  @Roles(UserRole.ADMIN, UserRole.OPERATOR, UserRole.VIEWER)
  serverAptUpdates(
    @Param('serverId', ParseUUIDPipe) serverId: string,
    @Query() query: JobQueryDto,
  ) {
    return this.jobsService.serverAptUpdates(serverId, query.page, query.pageSize);
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ADMIN)
  approve(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.jobsService.approve(id, actor.id);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ADMIN, UserRole.OPERATOR)
  cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.jobsService.cancel(id, actor.id);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.jobsService.findOne(id);
  }
}
