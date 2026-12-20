import type { AuthenticatedUser } from '../auth/auth.types.js';
import { SubmitKycDto } from './dto/submit-kyc.dto.js';
import { SocialService } from './social.service.js';
export declare class KycController {
    private readonly socialService;
    constructor(socialService: SocialService);
    submit(user: AuthenticatedUser, request: SubmitKycDto): Promise<{
        is_verified: boolean;
        records: import("./social.service.js").KycRecordRow[];
    }>;
    getStatus(user: AuthenticatedUser): Promise<{
        is_verified: boolean;
        records: import("./social.service.js").KycRecordRow[];
    }>;
}
