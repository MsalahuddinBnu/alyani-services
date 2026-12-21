import type { AuthenticatedUser } from './auth.types.js';
import { AuthService } from './auth.service.js';
export declare class UsersController {
    private readonly authService;
    constructor(authService: AuthService);
    getMyProfile(user: AuthenticatedUser): Promise<import("./auth.service.js").UserProfile>;
}
