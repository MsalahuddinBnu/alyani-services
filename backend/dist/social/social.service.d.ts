import type { QueryResultRow } from 'pg';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { DatabaseService } from '../database/database.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type { CreateMessageDto } from './dto/create-message.dto.js';
import type { SubmitKycDto } from './dto/submit-kyc.dto.js';
export interface MessageRow extends QueryResultRow {
    id: string;
    booking_id: string;
    sender_id: string;
    content: string;
    created_at: Date;
    delivered_at: Date | null;
    seen_at: Date | null;
}
export interface KycRecordRow extends QueryResultRow {
    id: string;
    cnic_number: string;
    doc_or_issue_type: string;
    storage_path: string;
    status: string;
    created_at: Date;
}
export declare class SocialService {
    private readonly database;
    private readonly notifications;
    constructor(database: DatabaseService, notifications: NotificationsService);
    sendMessage(user: AuthenticatedUser, bookingId: string, message: CreateMessageDto): Promise<MessageRow>;
    getMessages(user: AuthenticatedUser, bookingId: string): Promise<{
        content: string;
        id: string;
        booking_id: string;
        sender_id: string;
        created_at: Date;
        delivered_at: Date | null;
        seen_at: Date | null;
    }[]>;
    markConversationSeen(user: AuthenticatedUser, bookingId: string): Promise<{
        updated: number;
        unread_count: number;
    }>;
    getUnreadChatCount(user: AuthenticatedUser): Promise<{
        unread_count: number;
    }>;
    submitKyc(user: AuthenticatedUser, request: SubmitKycDto): Promise<{
        is_verified: boolean;
        records: KycRecordRow[];
    }>;
    getKycStatus(user: AuthenticatedUser): Promise<{
        is_verified: boolean;
        records: KycRecordRow[];
    }>;
    private assertBookingParticipant;
    private countUnreadMessages;
    private assertProvider;
}
