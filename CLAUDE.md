# CLAUDE.md — Bulk SMS Platform (Nigeria)

Read this before every task. Build one phase per session; ask before choosing anything not covered here.

## What we're building

A bulk SMS **reseller** platform for Nigeria. Customers fund a wallet with Paystack, upload contacts,
register sender IDs and send SMS campaigns. We send through Termii's API (Africa's Talking later as backup).

## Stack

- Monorepo, pnpm workspaces: `apps/web`, `apps/api`, `apps/worker`, `packages/shared`
- Web: Next.js 15 (App Router, TypeScript, Tailwind, shadcn/ui)
- API: NestJS + Prisma + PostgreSQL
- Queue: Redis + BullMQ (worker is a separate process)
- Payments: Paystack · Email: Resend or Brevo
- Local dev: Docker Compose (Postgres + Redis) — see `docker-compose.yml`

## Hard rules

- Money is stored as **integer kobo**. Never floats.
- Wallet debits/credits run inside a DB transaction with row locking (`SELECT ... FOR UPDATE`).
- Credit wallets **only** from a verified Paystack webhook: check `x-paystack-signature` (HMAC SHA512 of raw body
  with the secret key), then call Paystack's verify endpoint. `transactions.reference` is unique (idempotency).
- Phone numbers are normalised to `234XXXXXXXXXX`; detect network (MTN/Airtel/Glo/9mobile) from the prefix.
- SMS page counting: GSM-7 = 160 chars for 1 page, then 153 per page; Unicode = 70, then 67 per page.
- All gateway calls go through an `SmsProvider` interface (`send(batch)`, `parseDeliveryReport(req)`).
  `TermiiProvider` is the first adapter. No gateway-specific code outside adapters.
- Sender IDs: max 11 chars, require CAC number or NIN, need admin approval before use.
- Campaign flow: clean numbers → count pages → quote cost → **debit first** → create message rows (queued) →
  enqueue batches of 100–500 → worker sends with retries/backoff → delivery-report webhook updates status →
  refund failed messages to the wallet once the campaign settles.
- Every message is tagged `transactional` or `promotional` (promotional won't reach DND numbers).
- Uploads require an "I have consent from these contacts" checkbox (Nigeria Data Protection Act).
  KYC documents are stored encrypted.
- Block messages containing phishing patterns (BVN requests, "account blocked", fake bank links).

## Data model (Prisma)

| Table        | Key columns                                                                                    |
| ------------ | ---------------------------------------------------------------------------------------------- |
| users        | id, name, email, phone, passwordHash, role (customer/admin), kycStatus, createdAt              |
| wallets      | id, userId (unique), balanceKobo                                                               |
| transactions | id, userId, type (topup/debit/refund), amountKobo, reference (unique), status, createdAt       |
| sender_ids   | id, userId, name, sampleMessage, orgName, cacOrNin, status (pending/approved/rejected), reason |
| phonebooks   | id, userId, name                                                                               |
| contacts     | id, phonebookId, phone, name — unique (phonebookId, phone)                                     |
| campaigns    | id, userId, senderId, message, route, pages, recipientCount, costKobo, status, scheduledAt     |
| messages     | id, campaignId, phone, network, gatewayMessageId (indexed), status, error, costKobo            |
| pricing      | id, network, route, pricePerPageKobo                                                           |
| api_keys     | id, userId, keyHash, lastUsedAt                                                                |

## Phases

- [x] **0 Setup** — monorepo, Docker Compose, Prisma schema + first migration, `.env.example`, lint/test tooling
- [x] **1 Accounts + wallet** — signup, login, email verification, password reset; Paystack funding + webhook; transaction history
- [ ] **2 Contacts + sender IDs** — phonebooks, CSV/Excel upload, cleaning + network detection; sender ID request + admin approval
- [ ] **3 Sending** — composer with live page counter + cost quote; debit; queue; worker; Termii adapter; DLR webhook; auto-refunds
- [ ] **4 Reports + admin + deploy** — campaign reports; admin (users, pricing, top-ups, sender IDs); deploy to a VPS with HTTPS; live test on all 4 networks
- [ ] **5 Growth** — scheduled sends, templates, personalisation, developer API + docs, second gateway with failover, WhatsApp/OTP

## Testing

Unit tests are required for: wallet debit/credit/refund, phone normalisation + network detection,
page counting, Paystack signature verification. Use test API keys only (see `.env.example`).

## Commands

- `docker compose up -d` — start Postgres + Redis
- `cp .env.example .env` — then fill in test keys
- `pnpm install` — also builds `packages/shared` and generates the Prisma client
- `pnpm db:migrate` — apply migrations to the dev DB (`prisma migrate dev`; pass `--name x` to create one)
- `pnpm dev` — run web (:3000), api (:4000) and worker
- `pnpm test` — unit + integration tests (needs Postgres running; uses `TEST_DATABASE_URL`, auto-migrated)
- `pnpm lint` · `pnpm typecheck` · `pnpm build` · `pnpm format`

## Decisions made so far (keep consistent)

- Pinned majors: Next.js 15, NestJS 11, Prisma 6, TypeScript 5, ESLint 9, Vitest 3 (api tests use SWC for decorators).
- Money columns: wallet/transaction/campaign totals are Postgres `bigint` (Prisma `BigInt`) so wallets aren't capped
  at ~₦21m; per-page prices and per-message costs are `Int`. Convert with `toKoboNumber()` at the API edge.
  DB CHECK constraints: `wallets.balanceKobo >= 0`, `transactions.amountKobo > 0` (added by hand in the init migration).
- `WalletService` (apps/api/src/wallet) is the only code that changes balances: `debit`, `refund`, `completeTopup`.
  `debit`/`refund` accept an outer Prisma transaction (`db` arg) so campaign creation can debit atomically (Phase 3).
  Reference conventions: `topup-<hex>` (Paystack), `debit:<campaignId>`, `refund:<campaignId>`.
- Extra tables/columns beyond the data model: `auth_tokens` (hashed one-time tokens for email verification and
  password reset), `users.emailVerifiedAt`, `users.sessionVersion` (bumped on password reset to revoke sessions),
  `transactions.balanceAfterKobo/description/campaignId/metadata`, `contacts.network`, `api_keys.name/revokedAt`.
- Auth: JWT (7 days) in an httpOnly `bsms_session` cookie (SameSite=Lax; Bearer header also accepted for later API use).
  Passwords hashed with argon2 (`@node-rs/argon2`). Email must be verified before funding the wallet.
- The browser calls the API through Next rewrites (`/api/*` → `API_URL`), so the cookie is first-party.
- Email goes through an `EmailProvider` interface; `EMAIL_PROVIDER=console|resend|brevo` (console = dev only, prints links).
- Paystack: `initialize` creates a pending `topup` row; only the webhook credits, after signature check AND verify call.
  Amount or currency mismatch → row marked `failed`, not credited (needs admin review in Phase 4).
- Top-up limits: ₦100 – ₦10,000,000 (`MIN_TOPUP_KOBO`/`MAX_TOPUP_KOBO` in packages/shared).
- Phone prefixes for network detection live in `packages/shared/src/phone.ts`; verify against current NCC allocations.
