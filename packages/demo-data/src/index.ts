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

export const DEMO_RULES = [
  { name: 'Welcome reward', when: 'On joining', channel: 'SMS', priority: 10 },
  { name: 'Birthday treat', when: '7 days before birthday', channel: 'SMS', priority: 15 },
  {
    name: 'Reminder, 5 days left',
    when: '5 days before reward expires',
    channel: 'SMS',
    priority: 20,
  },
  {
    name: 'Reminder, last day',
    when: '1 day before reward expires',
    channel: 'Email',
    priority: 30,
  },
  {
    name: 'Win-back',
    when: '45 days since last visit, Tue to Thu 15:00',
    channel: 'SMS',
    priority: 40,
  },
];

export const DEMO_TABLES = Array.from({ length: 24 }, (_, i) => ({
  label: `T${i + 1}`,
  area: i < 8 ? 'bar' : i < 18 ? 'dining room' : 'garden',
  qrSlug: `gf-t${i + 1}`,
}));
