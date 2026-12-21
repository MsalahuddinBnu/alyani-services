import { Body, Controller, Get, Post } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { DevLoginDto } from './dto/dev-login.dto.js';
import { GoogleSignInDto } from './dto/google-sign-in.dto.js';
import { RequestOtpDto } from './dto/request-otp.dto.js';
import { VerifyOtpDto } from './dto/verify-otp.dto.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get('options')
  getOptions() {
    return this.authService.getOptions();
  }

  @Post('google')
  googleSignIn(@Body() request: GoogleSignInDto) {
    return this.authService.googleSignIn(request);
  }

  @Post('dev-login')
  devLogin(@Body() request: DevLoginDto) {
    return this.authService.devLogin(request);
  }

  @Post('request-otp')
  requestOtp(@Body() request: RequestOtpDto) {
    return this.authService.requestOtp(request);
  }

  @Post('verify-otp')
  verifyOtp(@Body() request: VerifyOtpDto) {
    return this.authService.verifyOtp(request);
  }
}
