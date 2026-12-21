import { IsIn } from 'class-validator';
import { AuthRole } from '../auth.types.js';

export class DevLoginDto {
  @IsIn([AuthRole.Customer, AuthRole.Provider])
  role!: AuthRole.Customer | AuthRole.Provider;
}
