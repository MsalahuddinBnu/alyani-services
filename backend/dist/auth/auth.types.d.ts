export declare enum AuthRole {
    Customer = "customer",
    Provider = "provider",
    Admin = "admin"
}
export interface AuthenticatedUser {
    id: string;
    phone: string | null;
    role: AuthRole;
}
export interface AuthTokenPayload {
    sub: string;
    phone: string | null;
    role: AuthRole;
}
