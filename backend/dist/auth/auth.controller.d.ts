import { AuthService } from './auth.service.js';
import { RequestOtpDto } from './dto/request-otp.dto.js';
import { VerifyOtpDto } from './dto/verify-otp.dto.js';
export declare class AuthController {
    private readonly authService;
    constructor(authService: AuthService);
    requestOtp(request: RequestOtpDto): Promise<{
        success: true;
        message: string;
    }>;
    verifyOtp(request: VerifyOtpDto): Promise<{
        access_token: string;
        user: import("./auth.service.js").UserProfile;
    }>;
}
