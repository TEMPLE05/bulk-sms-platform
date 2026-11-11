import { z } from 'zod';
import { MAX_TOPUP_KOBO, MIN_TOPUP_KOBO } from './money';
import { normalisePhone } from './phone';

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email('Enter a valid email address'));

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters');

export const phoneSchema = z.string().transform((value, ctx) => {
  const phone = normalisePhone(value);
  if (!phone) {
    ctx.addIssue({ code: 'custom', message: 'Enter a valid Nigerian mobile number' });
    return z.NEVER;
  }
  return phone;
});

export const signupSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(100),
  email: emailSchema,
  phone: phoneSchema,
  password: passwordSchema,
});
export type SignupInput = z.input<typeof signupSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password').max(128),
});
export type LoginInput = z.input<typeof loginSchema>;

export const tokenSchema = z.object({ token: z.string().min(10).max(200) });

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z.object({
  token: z.string().min(10).max(200),
  password: passwordSchema,
});

export const fundWalletSchema = z.object({
  amountKobo: z
    .number()
    .int('Amount must be whole kobo')
    .min(MIN_TOPUP_KOBO, 'Minimum top-up is ₦100')
    .max(MAX_TOPUP_KOBO, 'Maximum top-up is ₦10,000,000'),
});
export type FundWalletInput = z.input<typeof fundWalletSchema>;

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
