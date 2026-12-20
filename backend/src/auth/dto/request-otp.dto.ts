import { IsEnum, IsString, Matches } from 'class-validator';
import { AuthRole } from '../auth.types.js';

export class RequestOtpDto {
  @IsString()
  @Matches(/^\+?[1-9]\d{6,14}$/)
  phone!: string;

  @IsEnum(AuthRole)
  role!: AuthRole;
}
