var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, ServiceUnavailableException, UnauthorizedException, } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';
let GoogleTokenVerifier = class GoogleTokenVerifier {
    configService;
    client = new OAuth2Client();
    constructor(configService) {
        this.configService = configService;
    }
    async verify(idToken) {
        const clientId = this.configService.get('GOOGLE_CLIENT_ID');
        if (!clientId) {
            throw new ServiceUnavailableException('Google sign-in is not configured on the backend.');
        }
        const payload = await this.client
            .verifyIdToken({
            idToken,
            audience: clientId,
        })
            .then((ticket) => ticket.getPayload())
            .catch(() => {
            throw new UnauthorizedException('Google sign-in credential is invalid.');
        });
        if (!payload?.email ||
            payload.email_verified !== true ||
            !payload.sub) {
            throw new UnauthorizedException('Google sign-in requires a verified email address.');
        }
        return {
            email: payload.email.toLowerCase(),
            fullName: payload.name?.trim() || payload.email.split('@')[0] || 'Google user',
        };
    }
};
GoogleTokenVerifier = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [ConfigService])
], GoogleTokenVerifier);
export { GoogleTokenVerifier };
//# sourceMappingURL=google-token-verifier.js.map