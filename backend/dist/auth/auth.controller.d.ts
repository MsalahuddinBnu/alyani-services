import { AuthService } from './auth.service.js';
import { DevLoginDto } from './dto/dev-login.dto.js';
import { GoogleSignInDto } from './dto/google-sign-in.dto.js';
import { RequestOtpDto } from './dto/request-otp.dto.js';
import { VerifyOtpDto } from './dto/verify-otp.dto.js';
export declare class AuthController {
    private readonly authService;
    constructor(authService: AuthService);
    getOptions(): {
        dev_auth_bypass: boolean;
    };
    googleSignIn(request: GoogleSignInDto): Promise<import("./auth.service.js").AuthResponse>;
    devLogin(request: DevLoginDto): Promise<import("./auth.service.js").AuthResponse>;
    requestOtp(request: RequestOtpDto): Promise<{
        success: true;
        message: string;
    }>;
    verifyOtp(request: VerifyOtpDto): Promise<import("./auth.service.js").AuthResponse>;
}
