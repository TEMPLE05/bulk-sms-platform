# Bulk SMS Platform

A bulk SMS reseller platform for Nigeria: wallet funding with Paystack, contact uploads, sender ID registration,
campaign sending through Termii, and delivery reports.

The full spec, rules and build phases are in [CLAUDE.md](./CLAUDE.md).

## Getting started

Requires Node 20+, pnpm 10 and Docker.

```bash
cp .env.example .env        # fill in test keys
docker compose up -d        # Postgres + Redis
pnpm install
pnpm db:migrate             # create tables
pnpm dev                    # web http://localhost:3000, api http://localhost:4000, worker
pnpm test
```

With `EMAIL_PROVIDER=console` (the default), verification and password-reset links are printed in the API log.

To receive Paystack webhooks locally, expose the API with a tunnel (e.g. `ngrok http 4000`) and set the webhook URL in
the Paystack dashboard (test mode) to `https://<tunnel>/webhooks/paystack`.

Then open this folder in Claude Code and say:

> Read CLAUDE.md, then build Phase 0 and Phase 1.

For each later phase: "Read CLAUDE.md, then build Phase N."

## Structure (created in Phase 0)

```
apps/
  web/      Next.js dashboard (customers + admin)
  api/      NestJS API, Prisma, webhooks
  worker/   BullMQ worker that sends SMS
packages/
  shared/   Shared types, phone + page-count utils
```

## Compliance reminders

- Sender IDs must be registered with all four networks and tied to a verified user (CAC or NIN).
- Tag every message transactional or promotional; promotional SMS won't reach DND numbers.
- Confirm with your gateway what licensing you need as a reseller (NCC rules change).
