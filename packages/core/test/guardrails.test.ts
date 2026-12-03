import { describe, expect, it } from 'vitest';
import { decideSend, isQuietTime, resolveCollisions, type GuardRailSettings } from '../src';

const s: GuardRailSettings = {
  timezone: 'Europe/London',
  quietHours: { start: '21:00', end: '09:00' },
  weeklyMessageCap: 2,
};
const ok = { channel: 'sms' as const, hasConsent: true, marketingSentLast7Days: 0 };

describe('quiet hours', () => {
  it('handles windows that cross midnight in local time (GMT in winter)', () => {
    expect(isQuietTime(new Date('2026-12-02T21:30:00Z'), s)).toBe(true);
    expect(isQuietTime(new Date('2026-12-02T08:59:00Z'), s)).toBe(true);
    expect(isQuietTime(new Date('2026-12-02T09:00:00Z'), s)).toBe(false);
  });
  it('uses British Summer Time in summer', () => {
    // 08:30 UTC is 09:30 BST, so not quiet.
    expect(isQuietTime(new Date('2026-07-01T08:30:00Z'), s)).toBe(false);
    // 20:30 UTC is 21:30 BST, so quiet.
    expect(isQuietTime(new Date('2026-07-01T20:30:00Z'), s)).toBe(true);
  });
});

describe('decideSend', () => {
  it('blocks marketing without consent', () => {
    expect(
      decideSend({ ...ok, now: new Date('2026-12-02T12:00:00Z'), hasConsent: null }, s),
    ).toEqual({ ok: false, reason: 'no_consent' });
  });
  it('enforces the weekly cap', () => {
    expect(
      decideSend({ ...ok, now: new Date('2026-12-02T12:00:00Z'), marketingSentLast7Days: 2 }, s),
    ).toEqual({ ok: false, reason: 'weekly_cap' });
  });
  it('defers to the end of quiet hours', () => {
    const d = decideSend({ ...ok, now: new Date('2026-12-02T22:15:00Z') }, s);
    expect(d).toEqual({
      ok: false,
      reason: 'quiet_hours',
      retryAt: new Date('2026-12-03T09:00:00Z'),
    });
  });
  it('lets transactional messages (one-time codes) skip consent and caps', () => {
    expect(
      decideSend(
        {
          ...ok,
          hasConsent: false,
          marketingSentLast7Days: 9,
          transactional: true,
          now: new Date('2026-12-02T12:00:00Z'),
        },
        s,
      ),
    ).toEqual({ ok: true });
  });
});

describe('resolveCollisions', () => {
  it('sends only the highest-priority rule per guest', () => {
    const r = resolveCollisions([
      { ruleId: 'reminder', priority: 20, guestId: 'mary' },
      { ruleId: 'birthday', priority: 15, guestId: 'mary' },
      { ruleId: 'winback', priority: 40, guestId: 'tom' },
    ]);
    expect(r.send.map((x) => x.ruleId).sort()).toEqual(['birthday', 'winback']);
    expect(r.deferred.map((x) => x.ruleId)).toEqual(['reminder']);
  });
});
