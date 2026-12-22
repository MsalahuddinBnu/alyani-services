export declare function hashPassword(password: string): string;
export declare function verifyPassword(password: string, storedHash: string): boolean;
export declare function generateOpaqueToken(bytes?: number): string;
export declare function hashOpaqueToken(token: string): string;
