# AIS Flash Fund
## Link: https://alexklaus254-safety-spark-fund.aisflashfund.workers.dev/welcome

**Small, fast funding for AI safety.** The conference trip, the GPU hours, the course or the experiment that's holding a good idea back.

AIS Flash Fund is a mobile-first micro-crowdfunding platform for small AI safety projects ($50 to $10,000). Backers swipe through short project cards and pledge from $10. A project only goes ahead when it's backed by **at least 5 people from at least 5 different countries**, so support has to come from a crowd rather than from one well-connected contact.

> **Status:** live in commitment-only mode. Pledges are recorded, but payments are not switched on yet and nobody is charged.

---

## Why

Most AI safety funding comes from a handful of large funders. They do important work, but decisions take time and focus on bigger grants. That leaves a gap: a student who needs $600 to present at a conference, a researcher who needs $250 of compute to test an idea, a group running a reading course. These are too small for a big grant and too urgent to wait months.

Access is uneven too. Funding often runs through personal networks, and many capable people, especially in the Global South, don't have those connections. AIS Flash Fund fills the gap with many small backers from many places.

## How it works

| Rule | Value |
| --- | --- |
| Project budget | $50 – $10,000 |
| Minimum pledge | $10 |
| Maximum per backer, per project | budget ÷ 5 |
| Campaign length | 7 – 60 days |
| To qualify | ≥ 5 backers from ≥ 5 distinct regions |

- **Target reached and qualified** → funds release immediately.
- **Deadline passes, below target but qualified** → partial release, following the creator's "if partially funded" plan.
- **Otherwise** → every pledge is cancelled and nobody is charged.

A **region** is the billing country of the payment method, or the US state for US cards (e.g. `US-CA`). M-Pesa backers count as Kenya. Region always comes from the payment method, never from IP address.

**Fees are always shown up front.** The backer covers payment processing, grossed up so the project receives the full pledge: `charge = (pledge + fixed) ÷ (1 − pct)`. The creator pays a 3% platform fee at release.

## Features

**For backers**
- Swipe deck with spring physics: right to pledge, left to pass, up to save, plus undo and keyboard arrows on desktop
- Grid/list view, search, filters (cause area, budget, % funded, days left, region, endorsements) and sorting, including "needs a backer from your region"
- Pledge sheet with amount slider enforcing the minimum and per-backer cap, payment method choice and a full fee breakdown
- Reduce or cancel a pledge any time before it's charged
- Public Q&A and private messages to creators
- Suggest combining similar projects (e.g. people travelling to the same event); every creator has to agree
- Activity dashboard with pledge statuses, saved projects and updates from funded projects

**For creators**
- 5-step project wizard with autosaved drafts, a budget that must sum to the target, a minimum viable plan and a live card preview
- Dedicated flow for compute requests (GPU type, hours, duration, purpose)
- Creator dashboard: pledges, regions still needed, Q&A inbox, updates, release status, fees and payouts
- Profile link badges (GitHub, LinkedIn, LessWrong, Alignment Forum, Google Scholar) and endorsements

**Platform**
- Admin panel: review queue, reports, fee table, endorsers, matching pools, compute partners and analytics
- Notification preferences per type, dark mode, reduced-motion support, WCAG AA contrast
- All UI copy in a single strings file, ready for translation

## Tech stack

- **Frontend:** [TanStack Start](https://tanstack.com/start) + React 19, TypeScript, Tailwind CSS v4, shadcn/ui (Radix), Framer Motion, TanStack Query
- **Backend:** [Supabase](https://supabase.com): Postgres with Row-Level Security, Auth, Storage and Deno Edge Functions
- **Hosting:** Cloudflare Workers
- **Testing:** Vitest, Testing Library, and [PGlite](https://pglite.dev) (in-memory Postgres) for database tests
- **Tooling:** Bun, ESLint, Prettier

Planned payment providers: Stripe Connect (cards, Apple Pay, Google Pay) and Paystack (M-Pesa).

## Architecture

A few principles shape the codebase:

- **One source of truth for the rules.** All funding rules (limits, regions, release logic, fees) are pure, unit-tested functions in [`src/lib/rules.ts`](src/lib/rules.ts). The Edge Function imports the same module, and the database re-checks the limits in triggers. A parity test runs the same fixtures against both the TypeScript and SQL implementations.
- **Components never touch data directly.** The UI only calls async functions in `src/services/`, which wrap Supabase. Their signatures and return types (`src/types.ts`) are the contract between front end and back end.
- **Enforce on the server.** Limits, phone verification and the pledge state machine are enforced in Postgres (constraints, triggers, RLS), not only in the UI. Pledges are written only through the `pledges` Edge Function.
- **The platform never holds project money** (once payments go live). Backer funds go straight to the creator's own connected account; only the platform fee reaches the platform.

```
src/
├── routes/            # File-based routes (TanStack Router)
├── components/        # UI: project cards, swipe deck, pledge sheet, layout, settings…
├── services/          # Data access layer (the only thing components call)
├── lib/
│   ├── rules.ts       # Funding rules: pure, shared with the server
│   ├── fees.ts        # Processing and platform fee config
│   ├── pledge-plan.ts # Pledge create/reduce/cancel decisions
│   ├── launch.ts      # Launch switches (payments, pledging, auth methods)
│   └── strings.ts     # All UI copy
├── mocks/             # Sample projects and users used for seeding
├── integrations/      # Supabase client and generated types
└── test/              # App and database tests
supabase/
├── migrations/        # Schema, triggers, RLS, RPCs
├── functions/pledges/ # Edge Function: the only write path for pledges
└── tests/             # SQL tests (rules parity, limits, RLS)
scripts/               # Seed, smoke test, env checks, Supabase CLI wrapper
```

## Getting started

### Prerequisites

- [Bun](https://bun.sh)
- A [Supabase](https://supabase.com) project (the free tier is fine)

### Setup

```sh
git clone https://github.com/AlexKlaus254/safety-spark-fund.git
cd safety-spark-fund
bun install
cp .env.example .env.local   # then fill in your Supabase URL and keys
```

Apply the database schema and deploy the Edge Function to your Supabase project:

```sh
bunx supabase link --project-ref <your-project-ref>
bun run db:push
bun run fn:deploy
```

Optionally load the 20 sample projects (writes to the database, so it needs an explicit opt-in):

```sh
CONFIRM_LIVE_WRITES=yes bun run db:seed
```

Start the dev server:

```sh
bun run dev
```

### Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | browser | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | browser | Publishable (anon) key |
| `SUPABASE_SECRET_KEY` | scripts only | Service key for seeding. **Never** prefix with `VITE_` |
| `SEED_DEMO_EMAIL` | scripts only | Optional: email to sign in as the seeded demo user |
| `VITE_AUTH_METHODS` | browser | Sign-in methods to show: `password`, `email`, `google`, `github` |
| `VITE_PLEDGING_ENABLED` | browser | Set to `false` to pause new pledges |
| `VITE_CONTACT_EMAIL` | browser | Contact address shown in Help, Terms and Privacy |

See [`.env.example`](.env.example) and [`.env.production.example`](.env.production.example). Real `.env*` files are gitignored.

## Scripts

| Command | Description |
| --- | --- |
| `bun run dev` | Start the dev server |
| `bun run build` | Production build |
| `bun run test` | Unit, component and database tests (Vitest + PGlite) |
| `bun run lint` | ESLint |
| `bun run format` | Prettier |
| `bun run db:push` | Apply migrations to the linked Supabase project |
| `bun run db:test` | Run the SQL tests against the linked project |
| `bun run db:types` | Regenerate Supabase TypeScript types |
| `bun run fn:deploy` | Deploy Edge Functions |
| `bun run db:seed` | Seed sample data (requires `CONFIRM_LIVE_WRITES=yes`) |
| `bun run smoke` | End-to-end smoke test of the services (requires `CONFIRM_LIVE_WRITES=yes`) |
| `bun run deploy` | Check env, test, build and deploy to Cloudflare |

## Testing

```sh
bun run test            # everything
bunx tsc --noEmit       # type check
```

Database rules are tested by loading **every migration** into an in-memory Postgres (PGlite, see `src/test/db/harness.ts`), so triggers, RPCs and RLS policies are exercised without a running Supabase instance. The rules parity test checks that the TypeScript rules and the database agree on the same fixtures.

## Roadmap

- [x] Front end: swipe deck, project pages, creator wizard, dashboards, admin panel
- [x] Supabase backend: schema, RLS, auth, phone verification, pledges Edge Function
- [x] Creator messages, project combining, uploaded cover images
- [ ] Card payments via Stripe Connect (pledge now, charge at release)
- [ ] M-Pesa via Paystack (STK push at release, subaccount payouts)
- [ ] Append-only ledger, webhooks and the 7-day collection window
- [ ] Translations

## Contributing

Issues and pull requests are welcome. Before opening a PR, please make sure `bun run test`, `bunx tsc --noEmit`, `bun run lint` and `bun run build` all pass, and add tests for any new rule, trigger, RPC or RLS policy.

If you find a security issue, please report it privately rather than opening a public issue.
