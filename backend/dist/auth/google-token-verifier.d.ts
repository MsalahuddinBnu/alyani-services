import { ConfigService } from '@nestjs/config';
export interface GoogleIdentity {
    email: string;
    fullName: string;
}
export declare class GoogleTokenVerifier {
    private readonly configService;
    private readonly client;
    constructor(configService: ConfigService);
    verify(idToken: string): Promise<GoogleIdentity>;
}
