import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { CurrentUser } from './current-user.decorator.js';
import type { AuthenticatedUser } from './auth.types.js';
import { AuthService } from './auth.service.js';
import type { AuthResponse } from './auth.service.js';
import { DevLoginDto } from './dto/dev-login.dto.js';
import { EmailLoginDto } from './dto/email-login.dto.js';
import { EmailRegisterDto } from './dto/email-register.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { GoogleSignInDto } from './dto/google-sign-in.dto.js';
import { RefreshTokenDto } from './dto/refresh-token.dto.js';
import { RequestOtpDto } from './dto/request-otp.dto.js';
import { RequestEmailOtpDto } from './dto/request-email-otp.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { VerifyEmailOtpDto } from './dto/verify-email-otp.dto.js';
import { VerifyOtpDto } from './dto/verify-otp.dto.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  parseCookieValue,
} from './jwt.strategy.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get('options')
  getOptions() {
    return this.authService.getOptions();
  }

  @Get('session')
  @UseGuards(JwtAuthGuard)
  getSession(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getSession(user.id);
  }

  @Post('register')
  async register(
    @Body() request: EmailRegisterDto,
    @Req() req: Request,
  ) {
    return this.authService.registerWithEmail(request, req.ip);
  }

  @Post('login')
  async login(
    @Body() request: EmailLoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const auth = await this.authService.loginWithEmail(
      request,
      req.headers['user-agent'],
      req.ip,
    );
    this.setAuthCookies(req, res, auth);
    return auth;
  }

  @Post('forgot-password')
  forgotPassword(@Body() request: ForgotPasswordDto, @Req() req: Request) {
    return this.authService.forgotPassword(request, req.ip);
  }

  @Post('reset-password')
  resetPassword(@Body() request: ResetPasswordDto) {
    return this.authService.resetPassword(request);
  }

  @Post('verify-email')
  verifyEmail(@Body('token') token: string) {
    return this.authService.verifyEmail(token ?? '');
  }

  @Post('request-email-otp')
  requestEmailOtp(
    @Body() request: RequestEmailOtpDto,
    @Req() req: Request,
  ) {
    return this.authService.requestEmailOtp(request, req.ip);
  }

  @Post('verify-email-otp')
  async verifyEmailOtp(
    @Body() request: VerifyEmailOtpDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const auth = await this.authService.verifyEmailOtp(
      request,
      req.headers['user-agent'],
    );
    this.setAuthCookies(req, res, auth);
    return auth;
  }

  @Post('refresh')
  async refresh(
    @Body() body: RefreshTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken =
      parseCookieValue(req.headers.cookie, REFRESH_TOKEN_COOKIE) ??
      body?.refresh_token;
    const auth = await this.authService.refreshSession(
      refreshToken,
      req.headers['user-agent'],
    );
    this.setAuthCookies(req, res, auth);
    return auth;
  }

  @Post('logout')
  async logout(
    @Body() body: RefreshTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken =
      parseCookieValue(req.headers.cookie, REFRESH_TOKEN_COOKIE) ??
      body?.refresh_token;
    const result = await this.authService.logout(refreshToken);
    this.clearAuthCookies(req, res);
    return result;
  }

  @Post('google')
  async googleSignIn(
    @Body() request: GoogleSignInDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const auth = await this.authService.googleSignIn(request);
    this.setAuthCookies(req, res, auth);
    return auth;
  }

  @Post('dev-login')
  async devLogin(
    @Body() request: DevLoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const auth = await this.authService.devLogin(request);
    this.setAuthCookies(req, res, auth);
    return auth;
  }

  @Post('request-otp')
  requestOtp(@Body() request: RequestOtpDto) {
    return this.authService.requestOtp(request);
  }

  @Post('verify-otp')
  async verifyOtp(
    @Body() request: VerifyOtpDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const auth = await this.authService.verifyOtp(request);
    this.setAuthCookies(req, res, auth);
    return auth;
  }

  private isCrossSiteSecure(req: Request): boolean {
    const proto = req.headers['x-forwarded-proto'];
    return (
      process.env.NODE_ENV === 'production' ||
      req.secure ||
      proto === 'https'
    );
  }

  private setAuthCookies(req: Request, res: Response, auth: AuthResponse) {
    const secure = this.isCrossSiteSecure(req);
    const sameSite = secure ? 'none' : 'lax';
    res.cookie(ACCESS_TOKEN_COOKIE, auth.access_token, {
      httpOnly: true,
      secure,
      sameSite,
      path: '/',
      maxAge: 60 * 60 * 1000,
    });
    if (auth.refresh_token) {
      res.cookie(REFRESH_TOKEN_COOKIE, auth.refresh_token, {
        httpOnly: true,
        secure,
        sameSite,
        path: '/',
        maxAge: 30 * 24 * 60 * 60 * 1000,
      });
    }
  }

  private clearAuthCookies(req: Request, res: Response) {
    const secure = this.isCrossSiteSecure(req);
    const sameSite = secure ? 'none' : 'lax';
    res.clearCookie(ACCESS_TOKEN_COOKIE, {
      httpOnly: true,
      secure,
      sameSite,
      path: '/',
    });
    res.clearCookie(REFRESH_TOKEN_COOKIE, {
      httpOnly: true,
      secure,
      sameSite,
      path: '/',
    });
  }
}
