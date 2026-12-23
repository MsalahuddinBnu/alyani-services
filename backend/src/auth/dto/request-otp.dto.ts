import { IsEnum, IsString, Matches } from 'class-validator';
import { AuthRole } from '../auth.types.js';

export class RequestOtpDto {
  @IsString()
  @Matches(/^(?:03\d{9}|\+923\d{9})$/)
  phone!: string;

  @IsEnum(AuthRole)
  role!: AuthRole;
}
