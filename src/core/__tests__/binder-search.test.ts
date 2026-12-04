import { describe, expect, it } from 'vitest';
import {
  buildT2SMap,
  boundedDamerau,
  makeSearchField,
  matchBinderEntry,
  normQuery,
} from '../binder-search';
import type { SearchEntry } from '../types';

const t2s = buildT2SMap({ 爱: '愛', 国: '國' });

function makeDoc(name: string, rarity: string, role = '', wish = ''): SearchEntry {
  const fields = [
    makeSearchField('name', 100, name, name, '', true, false, t2s),
    makeSearchField('rarity', 90, rarity, '', '', false, false, t2s, true),
    role ? makeSearchField('role', 74, role, role, '职业', true, false, t2s) : null,
    wish ? makeSearchField('wish', 32, wish, wish, '愿望', false, true, t2s) : null,
  ].filter((f): f is NonNullable<typeof f> => Boolean(f));
  return {
    key: name,
    sig: '',
    tier: rarity === 'UR' ? 4 : rarity === 'SSR' ? 3 : 1,
    score: 100,
    fields,
    blob: fields.map((f) => f.compact).join(' '),
  };
}

describe('binder-search', () => {
  it('normalizes full-width characters, diacritics, and Traditional Chinese', () => {
    expect(normQuery('Ａｌｂｅｒｔ　愛國', t2s)).toEqual(['albert', '爱国']);
  });

  it('prevents rarity token UR from false-matching substrings like Pierre Curie', () => {
    const curie = makeDoc('Pierre Curie', 'SSR', '物理学家');
    const einstein = makeDoc('Albert Einstein', 'UR', '物理学家');
    expect(matchBinderEntry(curie, normQuery('UR', t2s))).toBeNull();
    expect(matchBinderEntry(einstein, normQuery('UR', t2s))).not.toBeNull();
  });

  it('matches typos via bounded Damerau-Levenshtein and multi-token AND', () => {
    expect(boundedDamerau('einstien', 'einstein', 2)).toBe(1);
    const einstein = makeDoc('Albert Einstein', 'UR', '物理学家', '想把相对论讲清楚');
    const hit = matchBinderEntry(einstein, normQuery('einstien 物理', t2s));
    expect(hit).not.toBeNull();
    expect(hit!.extra?.kind).toBe('role');
  });
});
