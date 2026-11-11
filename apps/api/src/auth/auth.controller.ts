import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  SESSION_COOKIE,
  signupSchema,
  tokenSchema,
} from '@bulksms/shared';
import { Body, Controller, Get, HttpCode, Post, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { User } from '@prisma/client';
import type { Response } from 'express';
import { z } from 'zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { AppConfig } from '../config/config';
import { AuthGuard, CurrentUser } from './auth.guard';
import { AuthService, SESSION_TTL_SECONDS, toPublicUser } from './auth.service';

// Stricter limit for endpoints that are attractive to brute-force or spam.
const STRICT = { default: { limit: 10, ttl: 60_000 } };

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: AppConfig,
  ) {}

  @Post('signup')
  @Throttle(STRICT)
  async signup(
    @Body(new ZodValidationPipe(signupSchema)) body: z.output<typeof signupSchema>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const user = await this.auth.signup(body);
    await this.setSession(res, user);
    return { user: toPublicUser(user) };
  }

  @Post('login')
  @HttpCode(200)
  @Throttle(STRICT)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: z.output<typeof loginSchema>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const user = await this.auth.login(body.email, body.password);
    await this.setSession(res, user);
    return { user: toPublicUser(user) };
  }

  @Post('logout')
  @HttpCode(200)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(SESSION_COOKIE, this.cookieOptions());
    return { ok: true };
  }

  @Get('me')
  @UseGuards(AuthGuard)
  me(@CurrentUser() user: User) {
    return { user: toPublicUser(user) };
  }

  @Post('verify-email')
  @HttpCode(200)
  @Throttle(STRICT)
  async verifyEmail(@Body(new ZodValidationPipe(tokenSchema)) body: z.output<typeof tokenSchema>) {
    const user = await this.auth.verifyEmail(body.token);
    return { user: toPublicUser(user) };
  }

  @Post('resend-verification')
  @HttpCode(200)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @UseGuards(AuthGuard)
  async resendVerification(@CurrentUser() user: User) {
    await this.auth.resendVerification(user);
    return { ok: true };
  }

  @Post('forgot-password')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async forgotPassword(
    @Body(new ZodValidationPipe(forgotPasswordSchema)) body: z.output<typeof forgotPasswordSchema>,
  ) {
    await this.auth.forgotPassword(body.email);
    return { ok: true, message: 'If an account exists for that email, a reset link is on its way.' };
  }

  @Post('reset-password')
  @HttpCode(200)
  @Throttle(STRICT)
  async resetPassword(
    @Body(new ZodValidationPipe(resetPasswordSchema)) body: z.output<typeof resetPasswordSchema>,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.resetPassword(body.token, body.password);
    // All sessions are revoked; make the user sign in with the new password.
    res.clearCookie(SESSION_COOKIE, this.cookieOptions());
    return { ok: true };
  }

  private async setSession(res: Response, user: User) {
    const token = await this.auth.signSession(user);
    res.cookie(SESSION_COOKIE, token, { ...this.cookieOptions(), maxAge: SESSION_TTL_SECONDS * 1000 });
  }

  private cookieOptions() {
    return { httpOnly: true, sameSite: 'lax' as const, secure: this.config.isProduction, path: '/' };
  }
}
