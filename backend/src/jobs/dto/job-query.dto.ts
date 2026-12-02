import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';
import { JobStatus, JobType } from '@prisma/client';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class JobQueryDto extends PaginationQueryDto {
  @IsUUID()
  @IsOptional()
  serverId?: string;

  @IsEnum(JobType)
  @IsOptional()
  type?: JobType;

  @IsEnum(JobStatus)
  @IsOptional()
  status?: JobStatus;

  @IsString()
  @IsOptional()
  search?: string;

  @Transform(({ value }: { value: unknown }) => {
    if (value === 'true' || value === true) {
      return true;
    }

    if (value === 'false' || value === false) {
      return false;
    }

    return value;
  })
  @IsBoolean()
  @IsOptional()
  awaitingApproval?: boolean;
}
