import { ALLERGENS, ALLERGEN_LABELS, type Allergen } from '@club/core';
import type { MenuDish } from '@club/demo-data';

/** Words guests use for each allergen. */
const SYNONYMS: Partial<Record<Allergen, string[]>> = {
  gluten: ['gluten', 'coeliac', 'celiac', 'wheat'],
  milk: ['milk', 'dairy', 'lactose'],
  tree_nuts: ['nut', 'nuts', 'tree nut', 'tree nuts'],
  peanuts: ['peanut', 'peanuts'],
  eggs: ['egg', 'eggs'],
  crustaceans: ['shellfish', 'prawn', 'crab', 'lobster', 'crustacean'],
  molluscs: ['mollusc', 'squid', 'mussel', 'oyster'],
};

export interface ParsedQuery {
  words: string[];
  avoid: Allergen[];
  dietary: ('vegan' | 'vegetarian')[];
}

/**
 * Phase 0 offline concierge: understands "chicken", "gluten free", "no nuts", "vegan".
 * Phase 2 swaps this for the Claude-powered concierge, which must still use @club/core wording for allergens.
 */
export function parseQuery(q: string): ParsedQuery {
  let text = ` ${q.toLowerCase().replace(/[^a-z0-9 -]/g, ' ')} `;
  const avoid = new Set<Allergen>();
  for (const a of ALLERGENS) {
    const words = SYNONYMS[a] ?? [ALLERGEN_LABELS[a].toLowerCase()];
    for (const w of words) {
      const re = new RegExp(
        `\\b(no|without|free of|avoid)\\s+${w}\\b|\\b${w}[ -]free\\b|\\b${w}\\b`,
        'g',
      );
      if (re.test(text)) {
        avoid.add(a);
        text = text.replace(re, ' ');
      }
    }
  }
  const dietary: ParsedQuery['dietary'] = [];
  if (/\bvegan\b/.test(text)) dietary.push('vegan');
  else if (/\bvegetarian|veggie\b/.test(text)) dietary.push('vegetarian');
  text = text.replace(/\b(vegan|vegetarian|veggie)\b/g, ' ');
  const stop = new Set([
    'do',
    'you',
    'have',
    'any',
    'is',
    'the',
    'a',
    'an',
    'some',
    'with',
    'dishes',
    'dish',
    'food',
    'options',
    'option',
    'what',
    'and',
    'or',
    'me',
    'show',
    'i',
    'want',
    'please',
    'are',
    'there',
    'something',
    'free',
  ]);
  const words = text
    .split(/\s+/)
    .filter((w) => w.length > 2 && !stop.has(w))
    .map((w) => w.replace(/s$/, ''));
  return { words, avoid: [...avoid], dietary };
}

export function matchesWords(d: MenuDish, words: string[]): boolean {
  if (!words.length) return true;
  const hay = `${d.dishName} ${d.description} ${d.tags.join(' ')} ${d.section}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}
