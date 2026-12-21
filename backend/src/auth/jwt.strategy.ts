import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AuthRole, AuthenticatedUser } from './auth.types.js';

function isAuthRole(value: unknown): value is AuthRole {
  return (
    value === AuthRole.Customer ||
    value === AuthRole.Provider ||
    value === AuthRole.Admin
  );
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(configService: ConfigService) {
    const secret = configService.get<string>('JWT_SECRET');
    if (!secret) {
      throw new Error('JWT_SECRET is missing from the repository-root .env file.');
    }

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  validate(payload: unknown): AuthenticatedUser {
    if (typeof payload !== 'object' || payload === null) {
      throw new UnauthorizedException('Invalid access token.');
    }

    const claims = payload as Record<string, unknown>;
    if (
      typeof claims.sub !== 'string' ||
      (typeof claims.phone !== 'string' && claims.phone !== null) ||
      !isAuthRole(claims.role)
    ) {
      throw new UnauthorizedException('Invalid access token.');
    }

    return {
      id: claims.sub,
      phone: claims.phone,
      role: claims.role,
    };
  }
}
