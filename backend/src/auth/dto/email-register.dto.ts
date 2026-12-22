import { IsEmail, IsIn, IsString, MaxLength, MinLength } from 'class-validator';
import { AuthRole } from '../auth.types.js';

export class EmailRegisterDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  full_name!: string;

  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @IsIn([AuthRole.Customer, AuthRole.Provider])
  role!: AuthRole.Customer | AuthRole.Provider;
}
