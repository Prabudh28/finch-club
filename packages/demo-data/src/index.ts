import { ALLERGENS, type Allergen, type DishAllergenInfo } from '@club/core';
import { DEMO_ITEMS, type DemoItem } from './items';

export { DEMO_ITEMS, type DemoItem };

/**
 * Optional private pitch data, injected at build time through VITE_PITCH_DATA (JSON).
 * Never set in CI: real venue data stays out of the public repository and site.
 */
interface PitchData {
  venue: { name: string; tagline: string; disclaimer: string; menus: string[] };
  dishes: MenuDish[];
}
const PITCH: PitchData | null = (() => {
  const raw = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_PITCH_DATA;
  return raw ? (JSON.parse(raw) as PitchData) : null;
})();

export const DEMO_VENUE = {
  slug: 'gilded-finch',
  timezone: 'Europe/London',
  name: 'The Gilded Finch',
  tagline: 'Your local, a little bit golden.',
  disclaimer: 'Concept demo with a fictional pub. Menu and allergen data are samples, not real.',
  menus: ['Main', 'Sunday Roast', 'Burgers', 'Pizza', 'Drinks'],
  ...PITCH?.venue,
};

export interface MenuDish extends DishAllergenInfo {
  id: string;
  menu: string;
  section: string;
  description: string;
  pricePence: number;
  tags: string[];
  dietary: string[];
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

export const DEMO_DISHES: MenuDish[] =
  PITCH?.dishes ??
  DEMO_ITEMS.map((i) => ({
    id: slug(i.name),
    dishName: i.name,
    menu: i.menu,
    section: i.section,
    description: i.description,
    pricePence: i.pricePence,
    tags: i.tags,
    dietary: i.dietary,
    approvedAt: '2026-12-01T10:00:00Z',
    rows: ALLERGENS.map((a: Allergen) => ({
      allergen: a,
      presence: i.contains.includes(a)
        ? 'contains'
        : i.mayContain.includes(a)
          ? 'may_contain'
          : 'free',
      note:
        a === 'gluten' && !i.contains.includes('gluten')
          ? 'Prepared in a kitchen that handles gluten'
          : null,
    })),
  }));

export const formatPrice = (p: number) => `£${(p / 100).toFixed(2)}`;

/** Mirrors the offers and journey rules in supabase/seed.sql (manager-editable defaults). */
export const DEMO_OFFERS = [
  {
    key: 'welcome',
    name: 'Welcome starter',
    text: 'A free starter on your next visit',
    validDays: 14,
    startsAfterHours: 12,
    days: 'Every day',
    validWeekdays: [1, 2, 3, 4, 5, 6, 7],
  },
  {
    key: 'birthday',
    name: 'Birthday dessert',
    text: 'A dessert on us for your birthday',
    validDays: 14,
    startsAfterHours: 0,
    days: 'Every day',
    validWeekdays: [1, 2, 3, 4, 5, 6, 7],
  },
  {
    key: 'referral',
    name: 'Bring a friend',
    text: '20% off food for you and your friend',
    validDays: 30,
    startsAfterHours: 0,
    days: 'Mon to Thu',
    validWeekdays: [1, 2, 3, 4],
  },
  {
    key: 'winback',
    name: 'We miss you',
    text: '2 for 1 mains, Monday to Thursday',
    validDays: 21,
    startsAfterHours: 0,
    days: 'Mon to Thu',
    validWeekdays: [1, 2, 3, 4],
  },
];

/** Mirrors the journey rules in supabase/seed.sql plus the Phase 3a defaults (internal.install_default_journeys). */
export const DEMO_JOURNEYS = [
  {
    id: 'j-welcome',
    name: 'Welcome reward',
    trigger: 'guest.joined',
    timing: { delay_hours: 0 },
    channel: 'sms',
    priority: 10,
    template: 'welcome',
  },
  {
    id: 'j-birthday',
    name: 'Birthday treat',
    trigger: 'guest.birthday_upcoming',
    timing: { days_before: 7 },
    channel: 'sms',
    priority: 15,
    template: 'birthday',
  },
  {
    id: 'j-remind-5',
    name: 'Reminder, 5 days left',
    trigger: 'reward.unredeemed',
    timing: { days_before_expiry: 5 },
    channel: 'sms',
    priority: 20,
    template: 'reminder_5_days',
  },
  {
    id: 'j-remind-1',
    name: 'Reminder, last day',
    trigger: 'reward.unredeemed',
    timing: { days_before_expiry: 1 },
    channel: 'email',
    priority: 30,
    template: 'reminder_last_day',
  },
  {
    id: 'j-winback',
    name: 'Win-back',
    trigger: 'guest.lapsed',
    timing: { days_since_visit: 45, send_window: { weekdays: [2, 3, 4], time: '15:00' } },
    channel: 'sms',
    priority: 40,
    template: 'winback',
  },
  {
    id: 'j-review',
    name: 'Review prompt',
    trigger: 'visit.review_prompt',
    timing: { hours_after: 2, min_days_between: 90 },
    channel: 'sms',
    priority: 50,
    template: 'review_prompt',
  },
] as const;

/** SMS versions of the seeded templates, for the offline demo's outbox. */
export const DEMO_TEMPLATES: Record<string, string> = {
  welcome:
    'Thanks for joining the Finch Club, {first_name}. Your free starter is ready from {active_from} until {expiry_date}: {reward_link} Reply STOP to opt out',
  birthday:
    "Happy almost-birthday, {first_name}. There's a dessert on us any time in the next 14 days: {reward_link} Reply STOP to opt out",
  reminder_5_days:
    '{first_name}, your free starter at The Gilded Finch runs out on {expiry_day}. Fancy a Sunday roast this weekend? {reward_link} Reply STOP to opt out',
  reminder_last_day:
    'Hi {first_name}, your free starter ends tomorrow. Show {reward_link} at the bar. Unsubscribe: {unsubscribe_link}',
  winback:
    "It's been a while, {first_name}. 2 for 1 mains Mon to Thu for the next 3 weeks: {reward_link} Reply STOP to opt out",
  review_prompt:
    'Thanks for coming in today, {first_name}. If you enjoyed it, a quick review helps us a lot: {review_link} Reply STOP to opt out',
};

export const DEMO_TABLES = Array.from({ length: 24 }, (_, i) => ({
  label: `T${i + 1}`,
  area: i < 8 ? 'bar' : i < 18 ? 'dining room' : 'garden',
  qrSlug: `gf-t${i + 1}`,
}));
