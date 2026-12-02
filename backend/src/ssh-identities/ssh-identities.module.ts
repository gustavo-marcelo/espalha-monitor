import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { SshIdentitiesController } from './ssh-identities.controller';
import { SshIdentitiesService } from './ssh-identities.service';

@Module({
  imports: [AuditModule],
  controllers: [SshIdentitiesController],
  providers: [SshIdentitiesService],
  exports: [SshIdentitiesService],
})
export class SshIdentitiesModule {}
