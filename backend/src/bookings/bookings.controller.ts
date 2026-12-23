import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { BookingsService } from './bookings.service.js';
import { CreateBidDto } from './dto/create-bid.dto.js';
import { CreateBookingDto } from './dto/create-booking.dto.js';
import { ProviderQuoteDto } from './dto/provider-quote.dto.js';
import { RequestProviderDto } from './dto/request-provider.dto.js';
import { UpdateBookingStatusDto } from './dto/update-booking-status.dto.js';

@Controller('bookings')
@UseGuards(JwtAuthGuard)
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() request: CreateBookingDto,
  ) {
    return this.bookingsService.create(user, request);
  }

  @Get('available')
  findAvailable(@CurrentUser() user: AuthenticatedUser) {
    return this.bookingsService.findAvailable(user);
  }

  @Get('mine')
  findMine(@CurrentUser() user: AuthenticatedUser) {
    return this.bookingsService.findMine(user);
  }

  @Post(':id/request-provider')
  requestProvider(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) bookingId: string,
    @Body() request: RequestProviderDto,
  ) {
    return this.bookingsService.requestProvider(
      user,
      bookingId,
      request.provider_id,
    );
  }

  @Post(':id/broadcast')
  broadcastBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) bookingId: string,
  ) {
    return this.bookingsService.broadcastBooking(user, bookingId);
  }

  @Post(':id/accept')
  acceptFixedVisit(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) bookingId: string,
    @Body() body?: { counter_offer_pkr?: number },
  ) {
    return this.bookingsService.acceptFixedVisit(
      user,
      bookingId,
      body?.counter_offer_pkr,
    );
  }

  @Post(':id/quote')
  quote(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) bookingId: string,
    @Body() quote: ProviderQuoteDto,
  ) {
    return this.bookingsService.quote(user, bookingId, quote);
  }

  @Patch(':id/quote/approve')
  approveQuote(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) bookingId: string,
  ) {
    return this.bookingsService.approveQuote(user, bookingId);
  }

  @Get(':id/bids')
  listBids(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) bookingId: string,
  ) {
    return this.bookingsService.listBids(user, bookingId);
  }

  @Post(':id/bids')
  createBid(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) bookingId: string,
    @Body() bid: CreateBidDto,
  ) {
    return this.bookingsService.createBid(user, bookingId, bid);
  }

  @Post(':id/bids/:bidId/accept')
  acceptBid(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) bookingId: string,
    @Param('bidId', ParseUUIDPipe) bidId: string,
  ) {
    return this.bookingsService.acceptBid(user, bookingId, bidId);
  }

  @Post(':id/decline')
  declineJob(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) bookingId: string,
  ) {
    return this.bookingsService.declineJob(user, bookingId);
  }

  @Patch(':id/status')
  updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) bookingId: string,
    @Body() update: UpdateBookingStatusDto,
  ) {
    return this.bookingsService.updateStatus(user, bookingId, update.status);
  }
}
