var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { ForbiddenException, Injectable, NotFoundException, } from '@nestjs/common';
import { AuthRole } from '../auth/auth.types.js';
import { DatabaseService } from '../database/database.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
function maskPhoneNumbers(content) {
    return content
        .replace(/(?:\+?92|0092|0)[\s.-]*3\d{2}[\s.-]*\d{3}[\s.-]*\d{4}/g, '[Phone hidden until booking accepted]')
        .replace(/(?:\+?92|0092|0)[\s.-]*\d{2,3}[\s.-]*\d{3,4}[\s.-]*\d{3,4}/g, '[Phone hidden until booking accepted]')
        .replace(/\b\d[\d\s.-]{6,}\d\b/g, '[Phone hidden until booking accepted]');
}
let SocialService = class SocialService {
    database;
    notifications;
    constructor(database, notifications) {
        this.database = database;
        this.notifications = notifications;
    }
    async sendMessage(user, bookingId, message) {
        const booking = await this.assertBookingParticipant(user, bookingId);
        const isAccepted = !['searching', 'bidding'].includes(booking.status);
        const rawContent = message.content.trim();
        const content = isAccepted ? rawContent : maskPhoneNumbers(rawContent);
        const result = await this.database.query(`INSERT INTO public.messages (booking_id, sender_id, content)
       VALUES ($1, $2, $3)
       RETURNING id, booking_id, sender_id, content, created_at`, [bookingId, user.id, content]);
        const savedMessage = result.rows[0];
        if (!savedMessage) {
            throw new Error('Message insert returned no row.');
        }
        const recipientId = user.id === booking.customer_id
            ? booking.provider_id
            : booking.customer_id;
        if (recipientId) {
            const preview = savedMessage.content.length > 80
                ? `${savedMessage.content.slice(0, 77)}...`
                : savedMessage.content;
            await this.notifications.notifyUser({ query: this.database.query.bind(this.database) }, recipientId, {
                title_en: 'New Booking Message',
                title_ur: 'بکنگ کا نیا پیغام',
                body_en: preview,
                body_ur: preview,
                event_key: `chat-msg:${savedMessage.id}`,
                booking_id: bookingId,
            });
        }
        return savedMessage;
    }
    async getMessages(user, bookingId) {
        const booking = await this.assertBookingParticipant(user, bookingId);
        const isAccepted = !['searching', 'bidding'].includes(booking.status);
        const result = await this.database.query(`SELECT id, booking_id, sender_id, content, created_at
       FROM public.messages
       WHERE booking_id = $1
       ORDER BY created_at ASC, id ASC`, [bookingId]);
        return isAccepted
            ? result.rows
            : result.rows.map((row) => ({
                ...row,
                content: maskPhoneNumbers(row.content),
            }));
    }
    async submitKyc(user, request) {
        this.assertProvider(user);
        const cnicNumber = request.cnic_number.replaceAll('-', '');
        return this.database.transaction(async (client) => {
            const profileResult = await client.query(`UPDATE public.provider_profiles
         SET cnic_number = $2, is_verified = FALSE, updated_at = NOW()
         WHERE user_id = $1
         RETURNING is_verified`, [user.id, cnicNumber]);
            if (!profileResult.rows[0]) {
                throw new NotFoundException('Provider profile was not found.');
            }
            await client.query(`UPDATE public.kyc_and_disputes
         SET status = 'superseded'
         WHERE user_id = $1 AND record_type = 'kyc_doc' AND status = 'pending'`, [user.id]);
            const records = [];
            for (const path of request.document_paths) {
                const result = await client.query(`INSERT INTO public.kyc_and_disputes (
             user_id, record_type, doc_or_issue_type, cnic_number, storage_path
           )
           VALUES ($1, 'kyc_doc', 'cnic_document', $2, $3)
           RETURNING id, cnic_number, doc_or_issue_type, storage_path,
                     status, created_at`, [user.id, cnicNumber, path.trim()]);
                const record = result.rows[0];
                if (!record) {
                    throw new Error('KYC insert returned no row.');
                }
                records.push(record);
            }
            await this.notifications.notifyAdmins(client, {
                title_en: 'New Approval Request',
                title_ur: 'نئی اپروول درخواست',
                body_en: 'A provider submitted KYC documents for review.',
                body_ur: 'ایک پرووائیڈر نے تصدیق کے لیے دستاویزات جمع کرائی ہیں۔',
            });
            return {
                is_verified: false,
                records,
            };
        });
    }
    async getKycStatus(user) {
        this.assertProvider(user);
        const profileResult = await this.database.query(`SELECT is_verified
       FROM public.provider_profiles
       WHERE user_id = $1`, [user.id]);
        const profile = profileResult.rows[0];
        if (!profile) {
            throw new NotFoundException('Provider profile was not found.');
        }
        const records = await this.database.query(`SELECT id, cnic_number, doc_or_issue_type, storage_path, status, created_at
       FROM public.kyc_and_disputes
       WHERE user_id = $1 AND record_type = 'kyc_doc'
       ORDER BY created_at DESC, id DESC`, [user.id]);
        return {
            is_verified: profile.is_verified,
            records: records.rows,
        };
    }
    async assertBookingParticipant(user, bookingId) {
        if (user.role !== AuthRole.Customer && user.role !== AuthRole.Provider) {
            throw new ForbiddenException('Only booking participants can access chat.');
        }
        const result = await this.database.query(`SELECT b.id, b.customer_id, b.provider_id, b.category_id, b.status
       FROM public.bookings AS b
       WHERE b.id = $1
         AND (
           b.customer_id = $2
           OR b.provider_id = $2
           OR (
             $3::varchar = 'provider'
             AND b.status IN ('searching', 'bidding')
             AND EXISTS (
               SELECT 1
               FROM public.provider_profiles AS pp
               JOIN public.provider_services AS ps
                 ON ps.provider_id = pp.user_id
                AND ps.category_id = b.category_id
               WHERE pp.user_id = $2
                 AND pp.is_online = TRUE
                 AND pp.is_verified = TRUE
                 AND pp.is_locked = FALSE
             )
           )
         )`, [bookingId, user.id, user.role]);
        const booking = result.rows[0];
        if (!booking) {
            throw new NotFoundException('Booking was not found for this user.');
        }
        return booking;
    }
    assertProvider(user) {
        if (user.role !== AuthRole.Provider) {
            throw new ForbiddenException('This action is only available to providers.');
        }
    }
};
SocialService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DatabaseService,
        NotificationsService])
], SocialService);
export { SocialService };
//# sourceMappingURL=social.service.js.map