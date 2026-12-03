/** Mirrors internal.reward_problem() in the database so the offline demo behaves the same way. */
export type RewardProblem =
  'not_found' | 'already_redeemed' | 'not_active_yet' | 'expired' | 'not_valid_today';

export interface RewardState {
  activeFrom: Date;
  expiresAt: Date;
  redeemedAt: Date | null;
  validWeekdays: number[]; // ISO: 1 = Monday
}

export function isoWeekday(now: Date, timezone: string): number {
  const name = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, weekday: 'short' }).format(
    now,
  );
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(name) + 1;
}

export function rewardProblem(
  r: RewardState | null,
  now: Date,
  timezone: string,
): RewardProblem | null {
  if (!r) return 'not_found';
  if (r.redeemedAt) return 'already_redeemed';
  if (now < r.activeFrom) return 'not_active_yet';
  if (now >= r.expiresAt) return 'expired';
  if (!r.validWeekdays.includes(isoWeekday(now, timezone))) return 'not_valid_today';
  return null;
}

export const REWARD_PROBLEM_TEXT: Record<RewardProblem, string> = {
  not_found: 'No reward matches that code at this pub.',
  already_redeemed: 'This reward has already been used.',
  not_active_yet: 'This reward is not active yet.',
  expired: 'This reward has expired.',
  not_valid_today: 'This reward is not valid today.',
};

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Same alphabet and normalisation as the database. Uses the platform's secure random source. */
export function generateCode(
  random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n)),
): string {
  return [...random(8)].map((b) => ALPHABET[b % ALPHABET.length]).join('');
}

export function normaliseCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** "K7MP Q2XA": easier to read aloud at a noisy bar. */
export function formatCode(code: string): string {
  const c = normaliseCode(code);
  return c.length === 8 ? `${c.slice(0, 4)} ${c.slice(4)}` : c;
}
