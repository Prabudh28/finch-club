import { describe, expect, it } from 'vitest';
import { formatCode, generateCode, isoWeekday, normaliseCode, rewardProblem } from '../src';

const base = {
  activeFrom: new Date('2026-12-01T00:00:00Z'),
  expiresAt: new Date('2026-12-15T00:00:00Z'),
  redeemedAt: null,
  validWeekdays: [1, 2, 3, 4, 5, 6, 7],
};
const tz = 'Europe/London';

describe('rewardProblem', () => {
  const now = new Date('2026-12-03T12:00:00Z'); // a Thursday
  it('accepts a usable reward', () => expect(rewardProblem(base, now, tz)).toBeNull());
  it('reports each problem in the same order as the database', () => {
    expect(rewardProblem(null, now, tz)).toBe('not_found');
    expect(rewardProblem({ ...base, redeemedAt: now }, now, tz)).toBe('already_redeemed');
    expect(rewardProblem({ ...base, activeFrom: new Date('2026-12-04T00:00:00Z') }, now, tz)).toBe(
      'not_active_yet',
    );
    expect(rewardProblem({ ...base, expiresAt: now }, now, tz)).toBe('expired');
    expect(rewardProblem({ ...base, validWeekdays: [1, 2, 3] }, now, tz)).toBe('not_valid_today');
  });
  it('uses the pub’s local weekday, not UTC', () => {
    // 23:30 UTC on Sunday 28 June 2026 is 00:30 Monday in London (BST).
    expect(isoWeekday(new Date('2026-06-28T23:30:00Z'), tz)).toBe(1);
  });
});

describe('codes', () => {
  it('generates 8 characters without look-alikes', () => {
    for (let i = 0; i < 200; i++)
      expect(generateCode()).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{8}$/);
  });
  it('normalises and formats for staff', () => {
    expect(normaliseCode(' k7mp-q2xa ')).toBe('K7MPQ2XA');
    expect(formatCode('k7mpq2xa')).toBe('K7MP Q2XA');
  });
});
