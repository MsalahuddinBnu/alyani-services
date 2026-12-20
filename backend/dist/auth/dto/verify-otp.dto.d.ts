import { AuthRole } from '../auth.types.js';
export declare class VerifyOtpDto {
    phone: string;
    otp: string;
    role: AuthRole;
    full_name: string;
}
