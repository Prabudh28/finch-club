import { describe, expect, it } from 'vitest';
import { describeJourney } from '../src';

describe('describeJourney', () => {
  it('reads like the manager would say it', () => {
    expect(describeJourney('guest.joined', { delay_hours: 0 })).toBe('On joining');
    expect(describeJourney('guest.birthday_upcoming', { days_before: 7 })).toBe(
      '7 days before their birthday',
    );
    expect(describeJourney('reward.unredeemed', { days_before_expiry: 1 })).toBe(
      '1 day before a reward expires',
    );
    expect(
      describeJourney('guest.lapsed', {
        days_since_visit: 45,
        send_window: { weekdays: [2, 3, 4], time: '15:00' },
      }),
    ).toBe('45 days since their last visit, Tue to Thu from 15:00');
    expect(describeJourney('visit.review_prompt', { hours_after: 2, min_days_between: 90 })).toBe(
      '2 hours after a visit, at most every 90 days',
    );
  });
});
