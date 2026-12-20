import { Body, Controller, Post } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { RequestOtpDto } from './dto/request-otp.dto.js';
import { VerifyOtpDto } from './dto/verify-otp.dto.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('request-otp')
  requestOtp(@Body() request: RequestOtpDto) {
    return this.authService.requestOtp(request);
  }

  @Post('verify-otp')
  verifyOtp(@Body() request: VerifyOtpDto) {
    return this.authService.verifyOtp(request);
  }
}
