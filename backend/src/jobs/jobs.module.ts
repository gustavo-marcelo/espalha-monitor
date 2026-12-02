import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { JobsController } from './jobs.controller';
import { JobsService } from './jobs.service';
import { JobProcessor } from './job.processor';
import { MetricsScheduler } from './metrics.scheduler';
import { RetentionService } from '../maintenance/retention.service';
import { AuditModule } from '../audit/audit.module';
import { SshModule } from '../ssh/ssh.module';

@Module({
  imports: [ScheduleModule.forRoot(), AuditModule, SshModule],
  controllers: [JobsController],
  providers: [JobsService, JobProcessor, MetricsScheduler, RetentionService],
  exports: [JobsService],
})
export class JobsModule {}
