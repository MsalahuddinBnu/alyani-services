import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { SettleWalletDto } from './dto/settle-wallet.dto.js';
import { WalletService } from './wallet.service.js';

@Controller('wallet')
@UseGuards(JwtAuthGuard)
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  @Get('me')
  getMyWallet(@CurrentUser() user: AuthenticatedUser) {
    return this.walletService.getMyWallet(user);
  }

  @Post('settle')
  settle(
    @CurrentUser() user: AuthenticatedUser,
    @Body() payment: SettleWalletDto,
  ) {
    return this.walletService.settle(user, payment);
  }
}
