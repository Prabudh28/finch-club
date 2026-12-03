# 5. Journeys run in Postgres and write to an outbox

Status: accepted, 2026-12-04

## Context

Birthday treats, reward reminders, review prompts and win-backs must fire on time, exactly once, and never break the
guard rails (consent per channel, quiet hours, a weekly cap, one message per guest per run). The free tier has no
always-on worker, and no SMS or email provider is connected yet.

## Decision

- `internal.journey_candidates` is a pure query that lists every event wanting a message now.
- `internal.run_journeys` claims each event with a row in `public.messages`, unique on `(guest_id, dedupe_key)`, before
  doing anything else. Re-running is always safe, and a parallel run cannot handle an event twice.
- Guard rails are checked in SQL and every outcome is stored, including `suppressed` with a reason. A held-back
  message is evidence that the rules work, and feeds analytics.
- Rewards are issued when a rule fires even if no message may be sent, so the guest still sees them in the app.
- pg_cron runs the engine hourly. Managers can also run it from the console.
- Messages wait in the outbox (`status = 'queued'`, `scheduled_for`) until a sender is connected. A sender (an Edge
  Function calling an SMS or email provider) only has to read due rows and mark them sent: it holds no business rules.

## Consequences

- Business rules live in one place and are covered by SQL tests (`supabase/tests/500_journeys.sql`).
- The TypeScript guard rails in `@club/core` mirror the SQL for the console preview and the offline demo.
- Turning on real sending is a small, separate change that needs the owner's provider account and approval.
