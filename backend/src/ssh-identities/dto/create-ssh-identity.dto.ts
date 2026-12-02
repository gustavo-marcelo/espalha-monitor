import { IsString, MaxLength, MinLength } from 'class-validator';

export class CreateSshIdentityDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  remoteUsername!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(500)
  privateKeyRef!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  publicKeyFingerprint!: string;
}
