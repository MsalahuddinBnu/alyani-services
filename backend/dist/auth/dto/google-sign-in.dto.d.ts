import { AuthRole } from '../auth.types.js';
export declare class GoogleSignInDto {
    id_token: string;
    role: AuthRole.Customer | AuthRole.Provider;
}
