import { Module } from '@nestjs/common';
import { UpdatesModule } from '../updates/updates.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [UpdatesModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
