import {
  Body,
  Controller,
  Get,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { SubmitKycDto } from './dto/submit-kyc.dto.js';
import { SocialService } from './social.service.js';

@Controller('kyc')
@UseGuards(JwtAuthGuard)
export class KycController {
  constructor(private readonly socialService: SocialService) {}

  @Post('submit')
  submit(
    @CurrentUser() user: AuthenticatedUser,
    @Body() request: SubmitKycDto,
  ) {
    return this.socialService.submitKyc(user, request);
  }

  @Get('status')
  getStatus(@CurrentUser() user: AuthenticatedUser) {
    return this.socialService.getKycStatus(user);
  }
}
