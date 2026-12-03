import { describe, expect, it } from 'vitest';
import { parseQuery } from './search';

describe('parseQuery', () => {
  it('finds chicken dishes', () => {
    expect(parseQuery('Do you have any chicken dishes?')).toEqual({
      words: ['chicken'],
      avoid: [],
      dietary: [],
    });
  });
  it('reads "gluten-free" as an allergen to avoid', () => {
    expect(parseQuery('Is the chicken gluten-free?')).toMatchObject({
      words: ['chicken'],
      avoid: ['gluten'],
    });
  });
  it('understands everyday words for allergens and diets', () => {
    expect(parseQuery('vegan, no nuts')).toMatchObject({
      avoid: ['tree_nuts'],
      dietary: ['vegan'],
      words: [],
    });
    expect(parseQuery('dairy free')).toMatchObject({ avoid: ['milk'] });
  });
});
