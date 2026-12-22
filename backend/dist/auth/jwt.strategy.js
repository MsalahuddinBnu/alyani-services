var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AuthRole } from './auth.types.js';
export const ACCESS_TOKEN_COOKIE = 'alyani_access_token';
export const REFRESH_TOKEN_COOKIE = 'alyani_refresh_token';
export function parseCookieValue(cookieHeader, name) {
    if (!cookieHeader)
        return null;
    const pairs = cookieHeader.split(';');
    for (const pair of pairs) {
        const idx = pair.indexOf('=');
        if (idx === -1)
            continue;
        const key = pair.slice(0, idx).trim();
        if (key === name) {
            return decodeURIComponent(pair.slice(idx + 1).trim());
        }
    }
    return null;
}
function isAuthRole(value) {
    return (value === AuthRole.Customer ||
        value === AuthRole.Provider ||
        value === AuthRole.Admin);
}
let JwtStrategy = class JwtStrategy extends PassportStrategy(Strategy) {
    constructor(configService) {
        const secret = configService.get('JWT_SECRET');
        if (!secret) {
            throw new Error('JWT_SECRET is missing from the repository-root .env file.');
        }
        super({
            jwtFromRequest: ExtractJwt.fromExtractors([
                ExtractJwt.fromAuthHeaderAsBearerToken(),
                (req) => parseCookieValue(req?.headers?.cookie, ACCESS_TOKEN_COOKIE),
            ]),
            ignoreExpiration: false,
            secretOrKey: secret,
        });
    }
    validate(payload) {
        if (typeof payload !== 'object' || payload === null) {
            throw new UnauthorizedException('Invalid access token.');
        }
        const claims = payload;
        if (typeof claims.sub !== 'string' ||
            (typeof claims.phone !== 'string' && claims.phone !== null) ||
            !isAuthRole(claims.role)) {
            throw new UnauthorizedException('Invalid access token.');
        }
        return {
            id: claims.sub,
            phone: claims.phone,
            role: claims.role,
        };
    }
};
JwtStrategy = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [ConfigService])
], JwtStrategy);
export { JwtStrategy };
//# sourceMappingURL=jwt.strategy.js.map