var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards, } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { BookingsService } from './bookings.service.js';
import { CreateBidDto } from './dto/create-bid.dto.js';
import { CreateBookingDto } from './dto/create-booking.dto.js';
import { ProviderQuoteDto } from './dto/provider-quote.dto.js';
import { RequestProviderDto } from './dto/request-provider.dto.js';
import { UpdateBookingStatusDto } from './dto/update-booking-status.dto.js';
let BookingsController = class BookingsController {
    bookingsService;
    constructor(bookingsService) {
        this.bookingsService = bookingsService;
    }
    create(user, request) {
        return this.bookingsService.create(user, request);
    }
    findAvailable(user) {
        return this.bookingsService.findAvailable(user);
    }
    findMine(user) {
        return this.bookingsService.findMine(user);
    }
    requestProvider(user, bookingId, request) {
        return this.bookingsService.requestProvider(user, bookingId, request.provider_id);
    }
    broadcastBooking(user, bookingId) {
        return this.bookingsService.broadcastBooking(user, bookingId);
    }
    acceptFixedVisit(user, bookingId, body) {
        return this.bookingsService.acceptFixedVisit(user, bookingId, body?.counter_offer_pkr);
    }
    quote(user, bookingId, quote) {
        return this.bookingsService.quote(user, bookingId, quote);
    }
    approveQuote(user, bookingId) {
        return this.bookingsService.approveQuote(user, bookingId);
    }
    listBids(user, bookingId) {
        return this.bookingsService.listBids(user, bookingId);
    }
    createBid(user, bookingId, bid) {
        return this.bookingsService.createBid(user, bookingId, bid);
    }
    acceptBid(user, bookingId, bidId) {
        return this.bookingsService.acceptBid(user, bookingId, bidId);
    }
    declineJob(user, bookingId) {
        return this.bookingsService.declineJob(user, bookingId);
    }
    updateStatus(user, bookingId, update) {
        return this.bookingsService.updateStatus(user, bookingId, update.status);
    }
};
__decorate([
    Post(),
    __param(0, CurrentUser()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, CreateBookingDto]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "create", null);
__decorate([
    Get('available'),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "findAvailable", null);
__decorate([
    Get('mine'),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "findMine", null);
__decorate([
    Post(':id/request-provider'),
    __param(0, CurrentUser()),
    __param(1, Param('id', ParseUUIDPipe)),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, RequestProviderDto]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "requestProvider", null);
__decorate([
    Post(':id/broadcast'),
    __param(0, CurrentUser()),
    __param(1, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "broadcastBooking", null);
__decorate([
    Post(':id/accept'),
    __param(0, CurrentUser()),
    __param(1, Param('id', ParseUUIDPipe)),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "acceptFixedVisit", null);
__decorate([
    Post(':id/quote'),
    __param(0, CurrentUser()),
    __param(1, Param('id', ParseUUIDPipe)),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, ProviderQuoteDto]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "quote", null);
__decorate([
    Patch(':id/quote/approve'),
    __param(0, CurrentUser()),
    __param(1, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "approveQuote", null);
__decorate([
    Get(':id/bids'),
    __param(0, CurrentUser()),
    __param(1, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "listBids", null);
__decorate([
    Post(':id/bids'),
    __param(0, CurrentUser()),
    __param(1, Param('id', ParseUUIDPipe)),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, CreateBidDto]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "createBid", null);
__decorate([
    Post(':id/bids/:bidId/accept'),
    __param(0, CurrentUser()),
    __param(1, Param('id', ParseUUIDPipe)),
    __param(2, Param('bidId', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "acceptBid", null);
__decorate([
    Post(':id/decline'),
    __param(0, CurrentUser()),
    __param(1, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "declineJob", null);
__decorate([
    Patch(':id/status'),
    __param(0, CurrentUser()),
    __param(1, Param('id', ParseUUIDPipe)),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, UpdateBookingStatusDto]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "updateStatus", null);
BookingsController = __decorate([
    Controller('bookings'),
    UseGuards(JwtAuthGuard),
    __metadata("design:paramtypes", [BookingsService])
], BookingsController);
export { BookingsController };
//# sourceMappingURL=bookings.controller.js.map