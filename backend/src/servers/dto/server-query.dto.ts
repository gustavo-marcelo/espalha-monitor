import { ServerStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class ServerQueryDto extends PaginationQueryDto {
  @IsEnum(ServerStatus)
  @IsOptional()
  status?: ServerStatus;

  @IsUUID()
  @IsOptional()
  groupId?: string;

  @IsString()
  @MaxLength(120)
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
  enabled?: boolean;
}
