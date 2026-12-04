# AIS Flash Fund: notes for Claude Code

Micro-crowdfunding for small AI safety projects. Donors swipe and pledge; a project releases funds only when **≥5 donors from ≥5 distinct regions** have pledged. This file is the source of truth for backend work. Read it fully before changing anything.

See also `AGENTS.md` (Lovable sync rules: never force-push or rewrite pushed history on `main`).

## Current state

- Front end is complete: TanStack Start + React 19 + TypeScript + Tailwind v4 + shadcn/ui + Framer Motion. Package manager: **bun**.
- All data is mock, in `src/services/*` (backed by `src/services/db.ts` + `src/mocks/`). **Components only import from `@/services`.** Backend work = replace service function bodies; keep their signatures and return types (`src/types.ts`) so the UI keeps working.
- Funding rules are pure functions in `src/lib/rules.ts` (tested in `src/lib/rules.test.ts`). Fee config in `src/lib/fees.ts`. Reuse these; never duplicate the logic. Server-side code must enforce the same rules (share the module, or port it and test both against the same cases).
- All UI copy lives in `src/lib/strings.ts`.

## Live database (since 7 Nov 2026)

- The Supabase project in `.env.local` is **also the live site's database**. The 20 seeded sample projects are flagged `is_demo` (labelled "Demo", never accept pledges or questions).
- `bun run db:seed` and `bun run smoke` write test data, so they refuse to run unless `CONFIRM_LIVE_WRITES=yes`. Don't add test data to the live database.
- Deploy with `bun run deploy` (Cloudflare). Launch switches live in `src/lib/launch.ts`; payments are not live (`PAYMENTS_LIVE = false`).

## Target stack

- **Supabase**: Postgres, Auth, Row-Level Security, Edge Functions (Deno), `pg_cron`, Storage (cover images).
- **Stripe Connect (Express accounts)**: cards, Apple Pay, Google Pay.
- **Paystack**: M-Pesa (Kenya), with **subaccounts** for creator payouts.
- Money logic runs **only** in Supabase Edge Functions / Postgres functions. Never in the browser.

## Non-negotiable money rules

1. **The platform never holds project money.** Donor funds go straight to the creator's own Stripe connected account (direct charges) or Paystack subaccount (split payment). Only the platform fee reaches the platform account.
2. **Pledge now, charge later.** At pledge time, only save the payment method:
   - Card: Stripe SetupIntent on a platform Customer; collect billing address.
   - M-Pesa: store the phone number (+254) and pledge record. Collect via STK push at release.
3. **Release conditions** (evaluate with `evaluateProject` in `src/lib/rules.ts`):
   - target reached AND ≥5 donors from ≥5 regions → release immediately;
   - deadline passed, below target, ≥5 donors from ≥5 regions → partial release;
   - otherwise at the deadline → cancel all pledges; nobody is charged.
   - A project with record status `frozen` is never released or charged.
4. **Collection window**: after release triggers, attempt every charge. Give 7 days for retries / donor actions (`needs_action` for SCA or failed M-Pesa prompt). If successful charges then fall below 5 donors / 5 regions, refund every successful charge and mark the project not funded.
5. **Region** = payment method billing country; US cards use the billing state (`US-CA`). M-Pesa = `KE`. Region comes from the payment method, never from IP. IP is only a fraud signal.
6. **Limits**: budget $50–$10,000; pledge minimum $10; per-donor total cap per project = budget ÷ 5; deadline 7–60 days; no limit on donor count. Enforce in the database (constraints / RPC), not only the UI.
7. **Fees**:
   - The donor pays processing, grossed up: `charge = (pledge + fixed) / (1 - pct)`, rates from an admin-editable `fee_config` table (per method, optionally per country).
   - The creator pays a 3% platform fee at release (Stripe `application_fee_amount`; Paystack subaccount/split charge).
8. **Ledger**: an append-only `ledger_entries` table records every pledge, cancel, charge attempt, success, failure, refund, fee and payout, with processor IDs. Never update or delete ledger rows.
9. **Idempotency everywhere**: idempotency keys on every Stripe/Paystack call; webhooks verified (Stripe signature, Paystack `x-paystack-signature` HMAC-SHA512) and deduplicated by event ID.
10. **Anti-sybil**: one verified phone per account; flag the same card fingerprint, phone or device appearing across different donors on the same project.
11. Store no raw card or M-Pesa credentials; only processor tokens/IDs.
12. Use **test mode** for Stripe and Paystack until a human security review is done. Never commit secrets: use `.env.local` (gitignored) and Supabase secrets.

## Working rules

- Before writing payment code, check the **current** Stripe and Paystack docs. Do not rely on memory: APIs and country support change.
- Plan first, then implement in small steps. Commit at the end of each working step with a clear message.
- Keep `bun run test`, `bunx tsc --noEmit`, `bun run lint` and `bun run build` passing.
- Database rules are tested by loading **every migration** into an in-memory Postgres (PGlite, `src/test/db/harness.ts`). Add tests there for any new trigger, RPC or RLS policy. New enum values can't be used in policies/checks within the same migration: compare via `::text`.
- Write tests for every rule and every state transition (pledge → charged / cancelled / refunded / needs_action).
- Work on a feature branch. Merge to `main` only when the app runs; `main` syncs to Lovable.
- Ask the human before: switching Stripe/Paystack to live mode, changing fee percentages, deleting data, or anything touching real money.
