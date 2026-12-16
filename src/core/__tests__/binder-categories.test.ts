import { describe, expect, it } from 'vitest';
import {
  BINDER_CATEGORIES,
  BINDER_SUB_CATEGORIES,
  classifyBinderPrimaryKey,
  countBinderCategories,
  countBinderSubCategories,
  matchBinderCategory,
  mbtiTemperamentOf,
  memeSubCategoryOf,
  type BinderCategoryContext,
} from '../binder-categories';
import { GROUP_ID_BASE } from '../../data/group-questions';
import { HOK_SKINS, hokCardKey } from '../hok-pack';

const ALL_MEME_IDS = new Set(Array.from({ length: 50 }, (_, i) => 97700000001 + i));
const FAMOUS_IDS = new Set([1001, 1002]);

describe('binder-categories two-level taxonomy', () => {
  it('classifies all 50 curated meme codes (and raw IDs) into balanced sub-categories with zero gaps', () => {
    const counts: Record<string, number> = { abstract: 0, creator: 0, mentor: 0, pop: 0 };
    for (let i = 1; i <= 50; i++) {
      const code = `MEME${String(i).padStart(2, '0')}`;
      const byCode = memeSubCategoryOf(123456789 + i, code);
      const byRaw = memeSubCategoryOf(97700000000 + i);
      expect(byCode).toBe(byRaw);
      counts[byCode]++;
    }
    expect(counts.abstract + counts.creator + counts.mentor + counts.pop).toBe(50);
    expect(counts.abstract).toBeGreaterThanOrEqual(10);
    expect(counts.creator).toBeGreaterThanOrEqual(10);
    expect(counts.mentor).toBeGreaterThanOrEqual(8);
    expect(counts.pop).toBeGreaterThanOrEqual(10);
  });

  it('maps MBTI types to the 4 classic temperament groups accurately', () => {
    expect(mbtiTemperamentOf('INTJ')).toBe('nt');
    expect(mbtiTemperamentOf('enfp')).toBe('nf');
    expect(mbtiTemperamentOf('ISTJ')).toBe('sj');
    expect(mbtiTemperamentOf('ESTP')).toBe('sp');
    expect(mbtiTemperamentOf('')).toBeNull();
  });

  it('counts primary categories and matches secondary sub-categories across classic, group, meme, and hok', () => {
    const group1 = `${GROUP_ID_BASE + 1}:240`;
    const group2 = `${GROUP_ID_BASE + 2}:240`;
    const memeAbstract = '97700000001:300'; // 蔡徐坤
    const memeMentor = '97700000023:300'; // 罗翔
    const famousKey = '1001:400';
    const ordinaryKey = '555555:240';
    const urMid = HOK_SKINS.find((s) => s.tier === 4 && s.lane === '中路')!;
    const coupleSkin = HOK_SKINS.find((s) => /情侣|情人节/.test(`${s.tag} ${s.series} ${s.name}`))!;
    const hok1 = hokCardKey(urMid);
    const hok2 = hokCardKey(coupleSkin);

    const ctx: BinderCategoryContext = {
      memeIds: ALL_MEME_IDS,
      famousIds: FAMOUS_IDS,
      getGroupMeta: (id) => {
        if (id === GROUP_ID_BASE + 1) return { mbti: 'INTJ', birthday: '04-01' }; // NT + Aries (fire)
        if (id === GROUP_ID_BASE + 2) return { mbti: 'INFP', birthday: '07-01' }; // NF + Cancer (water)
        return null;
      },
    };

    const keys = [group1, group2, memeAbstract, memeMentor, famousKey, ordinaryKey, hok1, hok2];
    expect(BINDER_CATEGORIES.filter((c) => !c.hideWhenEmpty).map((c) => c.id)).toEqual(['all', 'classic', 'group', 'meme', 'hok']);
    expect(classifyBinderPrimaryKey(group1, ALL_MEME_IDS)).toBe('group');
    expect(classifyBinderPrimaryKey(memeAbstract, ALL_MEME_IDS)).toBe('meme');
    expect(classifyBinderPrimaryKey(hok1, ALL_MEME_IDS)).toBe('hok');
    expect(classifyBinderPrimaryKey(ordinaryKey, ALL_MEME_IDS)).toBe('classic');

    expect(countBinderCategories(keys, ctx)).toEqual({
      all: 8,
      classic: 2,
      group: 2,
      meme: 2,
      hok: 2,
      xmas: 0,
    });

    // Classic sub-categories
    expect(matchBinderCategory(famousKey, 'classic', 'famous', ctx)).toBe(true);
    expect(matchBinderCategory(ordinaryKey, 'classic', 'ordinary', ctx)).toBe(true);
    expect(countBinderSubCategories([famousKey, ordinaryKey], 'classic', ctx)).toEqual({
      all: 2,
      famous: 1,
      ordinary: 1,
    });

    // Group sub-categories (MBTI + Zodiac element)
    expect(matchBinderCategory(group1, 'group', 'nt', ctx)).toBe(true);
    expect(matchBinderCategory(group1, 'group', 'fire', ctx)).toBe(true);
    expect(matchBinderCategory(group1, 'group', 'water', ctx)).toBe(false);
    expect(matchBinderCategory(group2, 'group', 'nf', ctx)).toBe(true);
    expect(matchBinderCategory(group2, 'group', 'water', ctx)).toBe(true);
    const grpCounts = countBinderSubCategories([group1, group2], 'group', ctx);
    expect(grpCounts.nt).toBe(1);
    expect(grpCounts.nf).toBe(1);
    expect(grpCounts.fire).toBe(1);
    expect(grpCounts.water).toBe(1);

    // Meme sub-categories
    expect(matchBinderCategory(memeAbstract, 'meme', 'abstract', ctx)).toBe(true);
    expect(matchBinderCategory(memeMentor, 'meme', 'mentor', ctx)).toBe(true);
    expect(matchBinderCategory(memeMentor, 'meme', 'abstract', ctx)).toBe(false);

    // HOK sub-categories (lane + prestige/theme)
    expect(matchBinderCategory(hok1, 'hok', 'mid', ctx)).toBe(true);
    expect(matchBinderCategory(hok1, 'hok', 'prestige', ctx)).toBe(true);
    expect(matchBinderCategory(hok2, 'hok', 'couple', ctx)).toBe(true);
    expect(BINDER_SUB_CATEGORIES.hok.length).toBeGreaterThanOrEqual(10);
  });
});
