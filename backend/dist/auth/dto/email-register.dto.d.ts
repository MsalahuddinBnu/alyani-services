import { AuthRole } from '../auth.types.js';
export declare class EmailRegisterDto {
    full_name: string;
    email: string;
    password: string;
    role: AuthRole.Customer | AuthRole.Provider;
}
