import type { AuthenticatedUser } from '../auth/auth.types.js';
import { CreateMessageDto } from './dto/create-message.dto.js';
import { SocialService } from './social.service.js';
export declare class MessagesController {
    private readonly socialService;
    constructor(socialService: SocialService);
    sendMessage(user: AuthenticatedUser, bookingId: string, message: CreateMessageDto): Promise<import("./social.service.js").MessageRow>;
    getMessages(user: AuthenticatedUser, bookingId: string): Promise<{
        content: string;
        id: string;
        booking_id: string;
        sender_id: string;
        created_at: Date;
        delivered_at: Date | null;
        seen_at: Date | null;
    }[]>;
    markSeen(user: AuthenticatedUser, bookingId: string): Promise<{
        updated: number;
        unread_count: number;
    }>;
}
export declare class ChatReceiptsController {
    private readonly socialService;
    constructor(socialService: SocialService);
    getUnreadCount(user: AuthenticatedUser): Promise<{
        unread_count: number;
    }>;
}
