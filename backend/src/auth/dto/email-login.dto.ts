import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { AuthRole } from '../auth.types.js';

export class EmailLoginDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;

  @IsOptional()
  @IsIn([AuthRole.Customer, AuthRole.Provider, AuthRole.Admin])
  role?: AuthRole;
}
