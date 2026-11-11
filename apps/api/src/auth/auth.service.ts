import { PublicUser } from '@bulksms/shared';
import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { hash, verify } from '@node-rs/argon2';
import { AuthTokenType, Prisma, User } from '@prisma/client';
import { randomToken, sha256 } from '../common/crypto';
import { EmailService } from '../email/email.service';
import { Db, PrismaService } from '../prisma/prisma.service';
import { SessionPayload } from './auth.guard';

const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

// A real hash so login takes the same time whether or not the email exists.
const DUMMY_HASH_PROMISE = hash('timing-equaliser-not-a-password');

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    kycStatus: user.kycStatus,
    emailVerified: user.emailVerifiedAt !== null,
    createdAt: user.createdAt.toISOString(),
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly email: EmailService,
  ) {}

  async signup(input: { name: string; email: string; phone: string; password: string }) {
    const passwordHash = await hash(input.password);
    let user: User;
    let token: string;
    try {
      ({ user, token } = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            name: input.name,
            email: input.email,
            phone: input.phone,
            passwordHash,
            wallet: { create: {} },
          },
        });
        return {
          user: created,
          token: await this.issueToken(tx, created.id, 'email_verification', VERIFY_TTL_MS),
        };
      }));
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('An account with this email already exists');
      }
      throw err;
    }
    await this.email.sendVerification(user.email, user.name, token);
    return user;
  }

  async login(email: string, password: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    const ok = await verify(user?.passwordHash ?? (await DUMMY_HASH_PROMISE), password);
    if (!user || !ok) throw new UnauthorizedException('Incorrect email or password');
    return user;
  }

  signSession(user: User): Promise<string> {
    const payload: SessionPayload = { sub: user.id, sv: user.sessionVersion };
    return this.jwt.signAsync(payload, { expiresIn: SESSION_TTL_SECONDS });
  }

  async verifyEmail(token: string): Promise<User> {
    return this.prisma.$transaction(async (tx) => {
      const record = await this.consumeToken(tx, token, 'email_verification');
      return tx.user.update({
        where: { id: record.userId },
        data: { emailVerifiedAt: new Date() },
      });
    });
  }

  async resendVerification(user: User) {
    if (user.emailVerifiedAt) throw new BadRequestException('Email is already verified');
    const token = await this.prisma.$transaction(async (tx) => {
      await tx.authToken.deleteMany({ where: { userId: user.id, type: 'email_verification', usedAt: null } });
      return this.issueToken(tx, user.id, 'email_verification', VERIFY_TTL_MS);
    });
    await this.email.sendVerification(user.email, user.name, token);
  }

  /** Always succeeds from the caller's point of view, so it can't be used to discover accounts. */
  async forgotPassword(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) return;
    const token = await this.prisma.$transaction(async (tx) => {
      await tx.authToken.deleteMany({ where: { userId: user.id, type: 'password_reset', usedAt: null } });
      return this.issueToken(tx, user.id, 'password_reset', RESET_TTL_MS);
    });
    await this.email.sendPasswordReset(user.email, user.name, token);
  }

  async resetPassword(token: string, password: string) {
    const passwordHash = await hash(password);
    await this.prisma.$transaction(async (tx) => {
      const record = await this.consumeToken(tx, token, 'password_reset');
      await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash, sessionVersion: { increment: 1 } },
      });
      // Opening the reset link proves the user owns the inbox, so this also verifies the email.
      await tx.user.updateMany({
        where: { id: record.userId, emailVerifiedAt: null },
        data: { emailVerifiedAt: new Date() },
      });
      await tx.authToken.deleteMany({
        where: { userId: record.userId, type: 'password_reset', usedAt: null },
      });
    });
  }

  private async issueToken(db: Db, userId: string, type: AuthTokenType, ttlMs: number): Promise<string> {
    const token = randomToken();
    await db.authToken.create({
      data: { userId, type, tokenHash: sha256(token), expiresAt: new Date(Date.now() + ttlMs) },
    });
    return token;
  }

  private async consumeToken(db: Db, token: string, type: AuthTokenType) {
    // Atomic single-use: only one request can flip usedAt from null.
    const { count } = await db.authToken.updateMany({
      where: { tokenHash: sha256(token), type, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (count !== 1) throw new BadRequestException('This link is invalid or has expired');
    return db.authToken.findUniqueOrThrow({ where: { tokenHash: sha256(token) } });
  }
}
