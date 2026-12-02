import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { ServerGroupsController } from './server-groups.controller';
import { ServerGroupsService } from './server-groups.service';

@Module({
  imports: [AuditModule],
  controllers: [ServerGroupsController],
  providers: [ServerGroupsService],
  exports: [ServerGroupsService],
})
export class ServerGroupsModule {}
