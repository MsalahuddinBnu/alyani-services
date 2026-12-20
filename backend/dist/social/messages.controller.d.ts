import type { AuthenticatedUser } from '../auth/auth.types.js';
import { CreateMessageDto } from './dto/create-message.dto.js';
import { SocialService } from './social.service.js';
export declare class MessagesController {
    private readonly socialService;
    constructor(socialService: SocialService);
    sendMessage(user: AuthenticatedUser, bookingId: string, message: CreateMessageDto): Promise<import("./social.service.js").MessageRow>;
    getMessages(user: AuthenticatedUser, bookingId: string): Promise<import("./social.service.js").MessageRow[]>;
}
