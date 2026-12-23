import type { Request, Response } from 'express';
import type { AuthenticatedUser } from './auth.types.js';
import { AuthService } from './auth.service.js';
import type { AuthResponse } from './auth.service.js';
import { DevLoginDto } from './dto/dev-login.dto.js';
import { EmailLoginDto } from './dto/email-login.dto.js';
import { EmailRegisterDto } from './dto/email-register.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { GoogleSignInDto } from './dto/google-sign-in.dto.js';
import { RefreshTokenDto } from './dto/refresh-token.dto.js';
import { RequestOtpDto } from './dto/request-otp.dto.js';
import { RequestEmailOtpDto } from './dto/request-email-otp.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { VerifyEmailOtpDto } from './dto/verify-email-otp.dto.js';
import { VerifyOtpDto } from './dto/verify-otp.dto.js';
export declare class AuthController {
    private readonly authService;
    constructor(authService: AuthService);
    getOptions(): {
        dev_auth_bypass: boolean;
        web_push_public_key: string | null;
    };
    getSession(user: AuthenticatedUser): Promise<{
        user: import("./auth.service.js").UserProfile;
        provider_onboarding_complete: boolean;
    }>;
    register(request: EmailRegisterDto, req: Request): Promise<{
        success: true;
        message: string;
    }>;
    login(request: EmailLoginDto, req: Request, res: Response): Promise<AuthResponse>;
    forgotPassword(request: ForgotPasswordDto, req: Request): Promise<{
        success: true;
        message: string;
        dev_reset_token?: string;
    }>;
    resetPassword(request: ResetPasswordDto): Promise<{
        success: boolean;
        message: string;
    }>;
    verifyEmail(token: string): Promise<{
        success: boolean;
    }>;
    requestEmailOtp(request: RequestEmailOtpDto, req: Request): Promise<{
        success: true;
        message: string;
    }>;
    verifyEmailOtp(request: VerifyEmailOtpDto, req: Request, res: Response): Promise<AuthResponse>;
    refresh(body: RefreshTokenDto, req: Request, res: Response): Promise<AuthResponse>;
    logout(body: RefreshTokenDto, req: Request, res: Response): Promise<{
        success: true;
    }>;
    googleSignIn(request: GoogleSignInDto, req: Request, res: Response): Promise<AuthResponse>;
    devLogin(request: DevLoginDto, req: Request, res: Response): Promise<AuthResponse>;
    requestOtp(request: RequestOtpDto): Promise<{
        success: true;
        message: string;
    }>;
    verifyOtp(request: VerifyOtpDto, req: Request, res: Response): Promise<AuthResponse>;
    private isCrossSiteSecure;
    private setAuthCookies;
    private clearAuthCookies;
}
