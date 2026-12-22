import { AuthRole } from '../auth.types.js';
export declare class EmailLoginDto {
    email: string;
    password: string;
    role?: AuthRole;
}
