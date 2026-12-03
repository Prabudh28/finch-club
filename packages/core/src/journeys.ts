/** Plain-English descriptions of journey rules and outbox outcomes, shared by the console and its demo. */

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const num = (v: unknown, fallback: number) => (typeof v === 'number' ? v : fallback);

function weekdayRange(days: number[]): string {
  const sorted = [...days].sort((a, b) => a - b);
  const contiguous = sorted.every((d, i) => i === 0 || d === sorted[i - 1]! + 1);
  if (sorted.length > 2 && contiguous)
    return `${DAYS[sorted[0]! - 1]} to ${DAYS[sorted.at(-1)! - 1]}`;
  return sorted.map((d) => DAYS[d - 1]).join(', ');
}

export function describeJourney(trigger: string, timing: Record<string, unknown>): string {
  switch (trigger) {
    case 'guest.joined': {
      const h = num(timing.delay_hours, 0);
      return h ? `${plural(h, 'hour')} after joining` : 'On joining';
    }
    case 'guest.birthday_upcoming':
      return `${plural(num(timing.days_before, 7), 'day')} before their birthday`;
    case 'reward.unredeemed':
      return `${plural(num(timing.days_before_expiry, 5), 'day')} before a reward expires`;
    case 'guest.lapsed': {
      const base = `${plural(num(timing.days_since_visit, 45), 'day')} since their last visit`;
      const w = timing.send_window as { weekdays?: number[]; time?: string } | undefined;
      if (!w) return base;
      return `${base}, ${weekdayRange(w.weekdays ?? [1, 2, 3, 4, 5, 6, 7])}${w.time ? ` from ${w.time}` : ''}`;
    }
    case 'visit.review_prompt':
      return `${plural(num(timing.hours_after, 2), 'hour')} after a visit, at most every ${plural(num(timing.min_days_between, 90), 'day')}`;
    default:
      return trigger;
  }
}

export const SUPPRESS_REASON_TEXT: Record<string, string> = {
  no_consent: 'No marketing consent on any channel they gave us',
  weekly_cap: 'Weekly message cap reached',
  no_template: 'No message template for a channel they agreed to',
  template_error: 'Template is missing a field',
  offer_unavailable: 'Offer is switched off or already used up',
};
