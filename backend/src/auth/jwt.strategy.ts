import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import type { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AuthRole, AuthenticatedUser } from './auth.types.js';

export const ACCESS_TOKEN_COOKIE = 'alyani_access_token';
export const REFRESH_TOKEN_COOKIE = 'alyani_refresh_token';

export function parseCookieValue(
  cookieHeader: string | undefined,
  name: string,
): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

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
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        (req: Request) =>
          parseCookieValue(req?.headers?.cookie, ACCESS_TOKEN_COOKIE),
      ]),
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
