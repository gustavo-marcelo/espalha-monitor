import { IsEnum, IsUUID } from 'class-validator';
import { JobType } from '@prisma/client';

export class CreateJobDto {
  @IsUUID()
  serverId!: string;

  @IsEnum(JobType)
  type!: JobType;
}
