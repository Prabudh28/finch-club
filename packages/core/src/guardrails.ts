/**
 * Message guard rails: consent, quiet hours, weekly caps and rule collisions.
 * Pure functions so the scheduler (Edge Function) and the manager console preview share one source of truth.
 */
export type Channel = 'sms' | 'email';

export interface GuardRailSettings {
  timezone: string; // e.g. Europe/London
  quietHours: { start: string; end: string }; // "21:00" to "09:00", may cross midnight
  weeklyMessageCap: number;
}

export interface SendContext {
  now: Date;
  channel: Channel;
  hasConsent: boolean | null; // null = unknown, treated as no
  marketingSentLast7Days: number;
  transactional?: boolean; // e.g. one-time passcodes: exempt from caps, never from consent rules for marketing
}

export type SendDecision =
  | { ok: true }
  | { ok: false; reason: 'no_consent' | 'weekly_cap' }
  | { ok: false; reason: 'quiet_hours'; retryAt: Date };

const toMinutes = (hhmm: string): number => {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!m) throw new Error(`Invalid time "${hhmm}", expected HH:MM`);
  return Number(m[1]) * 60 + Number(m[2]);
};

/** Minutes past local midnight in the venue's timezone. */
export function localMinutes(now: Date, timezone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === 'hour')?.value);
  const m = Number(parts.find((p) => p.type === 'minute')?.value);
  return h * 60 + m;
}

export function isQuietTime(now: Date, s: GuardRailSettings): boolean {
  const t = localMinutes(now, s.timezone);
  const start = toMinutes(s.quietHours.start);
  const end = toMinutes(s.quietHours.end);
  if (start === end) return false;
  return start < end ? t >= start && t < end : t >= start || t < end;
}

/** Next moment quiet hours end, to the minute. */
export function quietHoursEnd(now: Date, s: GuardRailSettings): Date {
  const t = localMinutes(now, s.timezone);
  const end = toMinutes(s.quietHours.end);
  const wait = (end - t + 24 * 60) % (24 * 60);
  const next = new Date(now.getTime() + wait * 60_000);
  next.setUTCSeconds(0, 0);
  return next;
}

export function decideSend(ctx: SendContext, s: GuardRailSettings): SendDecision {
  if (!ctx.transactional && ctx.hasConsent !== true) return { ok: false, reason: 'no_consent' };
  if (!ctx.transactional && ctx.marketingSentLast7Days >= s.weeklyMessageCap)
    return { ok: false, reason: 'weekly_cap' };
  if (isQuietTime(ctx.now, s))
    return { ok: false, reason: 'quiet_hours', retryAt: quietHoursEnd(ctx.now, s) };
  return { ok: true };
}

export interface FiredRule {
  ruleId: string;
  priority: number; // lower wins
  guestId: string;
}

/** When several rules fire for one guest in the same run, only the highest-priority one sends. */
export function resolveCollisions(fired: FiredRule[]): {
  send: FiredRule[];
  deferred: FiredRule[];
} {
  const best = new Map<string, FiredRule>();
  for (const r of fired) {
    const cur = best.get(r.guestId);
    if (
      !cur ||
      r.priority < cur.priority ||
      (r.priority === cur.priority && r.ruleId < cur.ruleId)
    ) {
      best.set(r.guestId, r);
    }
  }
  const send = [...best.values()];
  return { send, deferred: fired.filter((r) => !send.includes(r)) };
}
