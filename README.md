# Finch Club: guest loyalty and AI menu platform for pubs

> Concept demo built around **The Gilded Finch**, a fictional North London pub. Menu and allergen data are samples, not real.

Most pub guests visit once and are never heard from again. Finch Club turns a table QR scan into an ongoing,
**consented** relationship: an instant menu with allergen filters, an optional members' club with a welcome reward,
automated reminders and birthday treats, feedback that reaches the manager in real time, and referrals.
Every offer, timing, message and menu detail is editable by the pub manager without code.

## Why it is built this way

The original brief gated the menu behind a four-field form, sent SMS offers without separate consent, let an AI
decide whether a dish was gluten-free, and only asked happy guests for Google reviews. Each of those is a legal
or safety problem in the UK, so the design changes them:

| Problem in the brief                           | What Finch Club does                                                                                      |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Menu blocked by a sign-up form                 | Menu opens instantly; joining is an optional banner                                                       |
| One form for name, phone, email, full birthday | First name plus phone **or** email; birthday is day and month only, asked later                           |
| Marketing texts without separate opt-in (PECR) | Separate SMS and email consent, stored in an append-only ledger with the exact wording shown              |
| AI guesses allergen safety                     | Allergen answers come from a manager-approved 14-allergen matrix, in fixed wording that never says "safe" |
| Review gating                                  | Same Google link for everyone; low scores also alert the manager                                          |
| Shareable reward codes                         | Single-use codes, stored hashed, redeemed by staff, row-locked against double use                         |

## Architecture

```mermaid
flowchart LR
  subgraph Guests
    QR[Table QR] --> G[Guest PWA<br/>React + Vite]
  end
  subgraph Staff
    A[Manager console<br/>React + Vite]
  end
  G -- anon key, RLS --> DB[(Supabase Postgres<br/>RLS on every table)]
  A -- staff JWT, RLS --> DB
  G --> EF[Edge Functions<br/>join, OTP, AI concierge]
  EF --> DB
  CRON[pg_cron every 15 min] --> J[Journey scheduler<br/>guard rails in @club/core]
  J --> DB
  J --> SMS[Twilio / Resend]
  EF --> LLM[Claude API<br/>grounded on menu data]
  DB --> AN[analytics schema<br/>silver and gold views]
  AN --> A
```

| Layer          | Choice                                                                                                                                       |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Front ends     | React 19, TypeScript, Vite, Tailwind CSS 4, Motion; installable PWA                                                                          |
| Data           | Supabase Postgres with row-level security on every table; multi-tenant by `venue_id`                                                         |
| Business logic | Postgres functions for anything money-like (issue and redeem rewards, consent, allergen approval)                                            |
| Shared domain  | `@club/core`: allergen wording, message guard rails (consent, quiet hours, weekly cap, collisions), templates and SMS segment costing        |
| Analytics      | Medallion-style views: `analytics.guest_lifecycle` (silver), `cohort_retention` and `daily_funnel` (gold)                                    |
| CI             | GitHub Actions: lint, format, type check, unit tests, builds, and a Postgres 16 job that applies every migration and runs the security tests |

## Repository layout

```
apps/guest           Guest menu PWA (QR landing, search, allergen filter, join banner)
apps/admin           Staff redeem screen and manager console (tables and QR, menu, allergens, offers, journeys)
packages/core        Pure TypeScript domain logic with unit tests
packages/backend     One Backend contract, two implementations: Supabase (live) and DemoBackend (offline)
packages/demo-data   Offline demo data, generated from supabase/seed.sql
packages/ui          Shared design tokens (Tailwind theme)
supabase/migrations  Schema, row-level security, functions, analytics views
supabase/tests       SQL tests for access control, consent, rewards, sign-up and redemption
e2e                  Playwright browser tests of the whole journey
docs/adr             Architecture decision records
```

## Run it

Requires Node 22, pnpm 10 and (for database tests) PostgreSQL 16 binaries or a `DATABASE_URL`.

```bash
pnpm install
pnpm dev:guest        # http://localhost:5173/?t=12
pnpm dev:admin        # http://localhost:5174
pnpm test             # unit tests
pnpm db:test          # migrations + seed + SQL security tests on a throwaway Postgres
pnpm lint && pnpm typecheck && pnpm build
```

Without Supabase settings the apps run in **offline demo mode**: the same rules run in the browser, the one-time
code is always `123456`, and the guest app and staff screen share state on one device. Try it: join in the guest
app, copy the code, then check and redeem it under Redeem in the console.

To go live, follow [docs/SETUP.md](docs/SETUP.md): Supabase project, two public variables, one secret, and the
deploy workflows apply the migrations and publish the site.

```bash
pnpm build:site && pnpm e2e   # builds /guest and /admin and runs the browser journey test
```

## What the tests prove

- Anonymous guests can read the menu but never guest data.
- Servers cannot browse guests or change prices; supervisors can mark a dish sold out and nothing else.
- Managers cannot stamp allergen approval directly; approval needs all 14 allergens, records who approved, and any later allergen edit withdraws it and hides the rows from guests.
- A manager of one pub cannot see or change another pub's data.
- Consent is append-only; staff cannot grant consent for a guest; strangers cannot probe consent.
- Reward codes are stored hashed, limited per guest, not usable before their start time, after expiry, twice, or at another venue.
- Message guard rails handle quiet hours across midnight and British Summer Time.
- Sign-up needs a verified email or phone from the token; contact details cannot be typed in or claimed from another member.
- Joining twice issues nothing new; the welcome reward never depends on marketing consent.
- A guest can re-reveal a lost code, which kills the old one; only the owner can do it.
- Staff can check a code with no side effects before redeeming; guests cannot use the staff check.
- A guest can delete their membership: consent and rewards go, visits stay as anonymous counts.
- In a real browser, a guest joins at table 12 and a server redeems the welcome starter exactly once (Playwright).
- Journeys handle each event once, hold back messages without consent or over the weekly cap, queue messages for the end
  of quiet hours, and send only the highest-priority message when two rules fire for one guest.

## Roadmap

| Phase                       | Scope                                                                                                                                                                                                               | Status  |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| 0. Foundations              | Monorepo, schema, RLS, seed, CI, design system, app shells                                                                                                                                                          | Done    |
| 1. Guest MVP                | Join with one-time code and separate consents, reward pass with QR, My rewards, staff check-then-redeem with camera scan, printable table QR cards, offline demo backend, deploy workflows, browser end-to-end test | Done    |
| 2. AI concierge and console | Claude-powered menu chat grounded on approved data, evaluation set in CI, full console editing with audit log                                                                                                       | Planned |
| 3a. Journeys                | Hourly journey engine in Postgres: welcome, birthday, reward reminders, review prompt, win-back; consent, quiet hours, weekly cap and collision rules in SQL; outbox; console Journeys and Messages screens         | Done    |
| 3b. Growth                  | Connect an SMS or email sender, feedback alerts, referrals, tiers, insights dashboard                                                                                                                               | Planned |
| 4. Polish and proof         | Accessibility audit, load test, end-to-end tests, demo video, case study                                                                                                                                            | Planned |

## Disclaimer

The Gilded Finch is fictional. This project is not affiliated with any pub operator. Allergen data in this
repository is illustrative and must not be relied on.
