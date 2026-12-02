import { ServerStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class UpdateServerDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  @IsOptional()
  name?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @IsOptional()
  address?: string;

  @IsInt()
  @Min(1)
  @Max(65535)
  @IsOptional()
  sshPort?: number;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @IsOptional()
  sshUsername?: string;

  @IsUUID()
  @IsOptional()
  identityId?: string;

  @IsUUID()
  @IsOptional()
  groupId?: string | null;

  @IsString()
  @MaxLength(255)
  @IsOptional()
  hostname?: string;

  @IsString()
  @MaxLength(100)
  @IsOptional()
  distribution?: string;

  @IsString()
  @MaxLength(50)
  @IsOptional()
  distributionVersion?: string;

  @IsString()
  @MaxLength(100)
  @IsOptional()
  kernelVersion?: string;

  @IsEnum(ServerStatus)
  @IsOptional()
  status?: ServerStatus;

  @Transform(({ value }: { value: unknown }) => value === true || value === 'true')
  @IsBoolean()
  @IsOptional()
  enabled?: boolean;
}
