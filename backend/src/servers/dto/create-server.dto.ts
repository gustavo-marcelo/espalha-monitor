import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateServerDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  address!: string;

  @IsInt()
  @Min(1)
  @Max(65535)
  @IsOptional()
  sshPort = 22;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  sshUsername!: string;

  @IsUUID()
  identityId!: string;

  @IsUUID()
  @IsOptional()
  groupId?: string;

  @IsString()
  @MaxLength(255)
  @IsOptional()
  hostname?: string;

  @Transform(({ value }: { value: unknown }) => value === true || value === 'true')
  @IsBoolean()
  @IsOptional()
  enabled = true;
}
