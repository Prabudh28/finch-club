import { describe, expect, it } from 'vitest';
import {
  ALLERGENS,
  answerAllergenQuestion,
  excludeByAllergens,
  SERVER_REMINDER,
  type DishAllergenInfo,
} from '../src';

const dish = (
  name: string,
  overrides: Partial<Record<string, 'contains' | 'may_contain'>> = {},
  approved = true,
): DishAllergenInfo => ({
  dishName: name,
  approvedAt: approved ? '2026-12-01T10:00:00Z' : null,
  rows: ALLERGENS.map((a) => ({ allergen: a, presence: overrides[a] ?? 'free' })),
});

describe('answerAllergenQuestion', () => {
  it('states a contained allergen and reminds the guest to tell staff', () => {
    const a = answerAllergenQuestion(dish('Fish and chips', { gluten: 'contains' }), 'gluten');
    expect(a.kind).toBe('contains');
    expect(a.text).toContain('contains gluten');
    expect(a.text).toContain(SERVER_REMINDER);
  });

  it('never calls a dish safe, even when free of the allergen', () => {
    const a = answerAllergenQuestion(dish('Grilled chicken salad'), 'gluten');
    expect(a.kind).toBe('free');
    expect(a.text.toLowerCase()).not.toContain('safe');
    expect(a.text).toContain('made without gluten ingredients');
  });

  it('says it does not know when the matrix is not approved', () => {
    expect(answerAllergenQuestion(dish('Pie', {}, false), 'milk').kind).toBe('unknown');
  });

  it('says it does not know when the matrix is incomplete', () => {
    const d = dish('Pie');
    d.rows = d.rows.filter((r) => r.allergen !== 'lupin');
    expect(answerAllergenQuestion(d, 'milk').kind).toBe('unknown');
  });
});

describe('excludeByAllergens', () => {
  const menu = [
    dish('A', { gluten: 'contains' }),
    dish('B', { gluten: 'may_contain' }),
    dish('C'),
    dish('D', {}, false),
  ];
  it('removes dishes containing the allergen and fails closed on unapproved dishes', () => {
    expect(excludeByAllergens(menu, ['gluten']).map((d) => d.dishName)).toEqual(['B', 'C']);
  });
  it('can also hide may-contain dishes', () => {
    expect(
      excludeByAllergens(menu, ['gluten'], { hideMayContain: true }).map((d) => d.dishName),
    ).toEqual(['C']);
  });
  it('returns everything when nothing is excluded', () => {
    expect(excludeByAllergens(menu, [])).toHaveLength(4);
  });
});
