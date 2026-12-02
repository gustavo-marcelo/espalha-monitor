import { Controller, Get, Query } from '@nestjs/common';
import { UpdatesQueryDto } from './dto/updates-query.dto';
import { UpdatesService } from './updates.service';

@Controller('updates')
export class UpdatesController {
  constructor(private readonly updatesService: UpdatesService) {}

  @Get()
  listLatest(@Query() query: UpdatesQueryDto) {
    return this.updatesService.listLatest(query.securityOnly ?? false);
  }
}
