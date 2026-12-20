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
let SocialService = class SocialService {
    database;
    notifications;
    constructor(database, notifications) {
        this.database = database;
        this.notifications = notifications;
    }
    async sendMessage(user, bookingId, message) {
        await this.assertBookingParticipant(user, bookingId);
        const result = await this.database.query(`INSERT INTO public.messages (booking_id, sender_id, content)
       VALUES ($1, $2, $3)
       RETURNING id, booking_id, sender_id, content, created_at`, [bookingId, user.id, message.content.trim()]);
        const savedMessage = result.rows[0];
        if (!savedMessage) {
            throw new Error('Message insert returned no row.');
        }
        return savedMessage;
    }
    async getMessages(user, bookingId) {
        await this.assertBookingParticipant(user, bookingId);
        const result = await this.database.query(`SELECT id, booking_id, sender_id, content, created_at
       FROM public.messages
       WHERE booking_id = $1
       ORDER BY created_at ASC, id ASC`, [bookingId]);
        return result.rows;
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
        const result = await this.database.query(`SELECT id FROM public.bookings
       WHERE id = $1 AND (customer_id = $2 OR provider_id = $2)`, [bookingId, user.id]);
        if (!result.rows[0]) {
            throw new NotFoundException('Booking was not found for this user.');
        }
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