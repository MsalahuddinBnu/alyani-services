import { IsIn, IsString, MinLength } from 'class-validator';
import { AuthRole } from '../auth.types.js';

export class GoogleSignInDto {
  @IsString()
  @MinLength(1)
  id_token!: string;

  @IsIn([AuthRole.Customer, AuthRole.Provider])
  role!: AuthRole.Customer | AuthRole.Provider;
}
