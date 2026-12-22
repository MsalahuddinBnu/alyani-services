import { ConfigService } from '@nestjs/config';
import { Strategy } from 'passport-jwt';
import { AuthenticatedUser } from './auth.types.js';
export declare const ACCESS_TOKEN_COOKIE = "alyani_access_token";
export declare const REFRESH_TOKEN_COOKIE = "alyani_refresh_token";
export declare function parseCookieValue(cookieHeader: string | undefined, name: string): string | null;
declare const JwtStrategy_base: new (...args: [opt: import("passport-jwt").StrategyOptionsWithRequest] | [opt: import("passport-jwt").StrategyOptionsWithoutRequest]) => Strategy & {
    validate(...args: any[]): unknown;
};
export declare class JwtStrategy extends JwtStrategy_base {
    constructor(configService: ConfigService);
    validate(payload: unknown): AuthenticatedUser;
}
export {};
