import {
  IsEnum,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { AuthRole } from '../auth.types.js';

export class VerifyOtpDto {
  @IsString()
  @Matches(/^\+?[1-9]\d{6,14}$/)
  phone!: string;

  @IsString()
  @Matches(/^\d{6}$/)
  otp!: string;

  @IsEnum(AuthRole)
  role!: AuthRole;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  full_name!: string;
}
