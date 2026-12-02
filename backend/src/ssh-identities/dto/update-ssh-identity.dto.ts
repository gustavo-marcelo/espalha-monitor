import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateSshIdentityDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  @IsOptional()
  name?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @IsOptional()
  remoteUsername?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(500)
  @IsOptional()
  privateKeyRef?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @IsOptional()
  publicKeyFingerprint?: string;
}
