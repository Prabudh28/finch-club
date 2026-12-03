/** The 14 allergens UK food businesses must declare (Food Information Regulations 2014). */
export const ALLERGENS = [
  'celery',
  'gluten',
  'crustaceans',
  'eggs',
  'fish',
  'lupin',
  'milk',
  'molluscs',
  'mustard',
  'tree_nuts',
  'peanuts',
  'sesame',
  'soya',
  'sulphites',
] as const;
export type Allergen = (typeof ALLERGENS)[number];
export type Presence = 'contains' | 'may_contain' | 'free';

export const ALLERGEN_LABELS: Record<Allergen, string> = {
  celery: 'Celery',
  gluten: 'Gluten',
  crustaceans: 'Crustaceans',
  eggs: 'Eggs',
  fish: 'Fish',
  lupin: 'Lupin',
  milk: 'Milk',
  molluscs: 'Molluscs',
  mustard: 'Mustard',
  tree_nuts: 'Tree nuts',
  peanuts: 'Peanuts',
  sesame: 'Sesame',
  soya: 'Soya',
  sulphites: 'Sulphites',
};

export interface AllergenRow {
  allergen: Allergen;
  presence: Presence;
  note?: string | null;
}

export interface DishAllergenInfo {
  dishName: string;
  approvedAt: string | null;
  rows: AllergenRow[];
}

/** Always appended to any allergen answer. The pub's staff, not software, make the final check. */
export const SERVER_REMINDER = 'Please tell your server about any allergy before you order.';

export type AllergenAnswer =
  | { kind: 'unknown'; text: string }
  | { kind: 'contains' | 'may_contain' | 'free'; text: string; source: AllergenRow };

/**
 * Turns an approved allergen row into fixed, pre-written wording.
 * The AI concierge must use this text verbatim and never phrase allergen safety itself.
 * Deliberately never uses the word "safe".
 */
export function answerAllergenQuestion(dish: DishAllergenInfo, allergen: Allergen): AllergenAnswer {
  const label = ALLERGEN_LABELS[allergen].toLowerCase();
  const row = dish.rows.find((r) => r.allergen === allergen);
  const complete = ALLERGENS.every((a) => dish.rows.some((r) => r.allergen === a));
  if (!dish.approvedAt || !row || !complete) {
    return {
      kind: 'unknown',
      text: `We don't have confirmed ${label} information for ${dish.dishName} right now. ${SERVER_REMINDER}`,
    };
  }
  const note = row.note ? ` ${row.note}.` : '';
  switch (row.presence) {
    case 'contains':
      return {
        kind: 'contains',
        source: row,
        text: `${dish.dishName} contains ${label}.${note} ${SERVER_REMINDER}`,
      };
    case 'may_contain':
      return {
        kind: 'may_contain',
        source: row,
        text: `${dish.dishName} may contain traces of ${label}.${note} ${SERVER_REMINDER}`,
      };
    case 'free':
      return {
        kind: 'free',
        source: row,
        text: `Our records list ${dish.dishName} as made without ${label} ingredients.${note} ${SERVER_REMINDER}`,
      };
  }
}

/** Dishes to hide when a guest filters out allergens. Unapproved dishes are hidden too (fail closed). */
export function excludeByAllergens<T extends DishAllergenInfo>(
  dishes: T[],
  exclude: Allergen[],
  opts: { hideMayContain?: boolean } = {},
): T[] {
  if (exclude.length === 0) return dishes;
  return dishes.filter((d) => {
    if (!d.approvedAt) return false;
    return exclude.every((a) => {
      const row = d.rows.find((r) => r.allergen === a);
      if (!row) return false;
      if (row.presence === 'contains') return false;
      if (row.presence === 'may_contain' && opts.hideMayContain) return false;
      return true;
    });
  });
}
