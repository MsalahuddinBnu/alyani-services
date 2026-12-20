import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { AuthRole } from './auth.types.js';
import type { AuthenticatedUser } from './auth.types.js';

@Injectable()
export class AdminOnlyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<{ user?: AuthenticatedUser }>();
    if (request.user?.role !== AuthRole.Admin) {
      throw new ForbiddenException('Admin access is required.');
    }
    return true;
  }
}
