import { describe, expect, it } from 'vitest';
import {
  BASE_CD,
  MARKET_MEME_FREE,
  SHELF_INTERVAL,
  baseLeft,
  formatCountdown,
  goldNeed,
  groupNeed,
  memeNeed,
  milestoneNeed,
  readGoldClaimLevel,
  readGroupClaimLevel,
  readMemeClaimLevel,
  slotKey,
} from '../market-rules';
import {
  HISTORICAL_OCCUPATION_NAMES,
  HISTORICAL_ROWS_ALL,
  MEME_EN_WORDS,
  MEME_PROFILES,
  MEME_SPEC,
  unmaskHistoricalId,
} from '../../data/historical-data.js';
import { MEME_OCCUPATION_CODES, MEME_ROWS_RAW } from '../../data/meme-data.js';

describe('market-rules', () => {
  it('uses a shortened 3-minute shelf interval and 5-minute basic cooldown', () => {
    expect(SHELF_INTERVAL).toBe(3 * 60 * 1000);
    expect(BASE_CD).toBe(5 * 60 * 1000);
    expect(slotKey(0)).toBe('3m#0');
    expect(slotKey(SHELF_INTERVAL * 7 + 500)).toBe('3m#7');
  });

  it('matches goldFamous, group, and meme milestone ladders identically', () => {
    const seq = [0, 10, 20, 40, 80, 100, 130, 250, 500].map(milestoneNeed);
    expect(seq).toEqual([10, 20, 40, 60, 100, 130, 160, 300, 600]);
    const state = { goldClaimLevel: 20, groupClaimLevel: 20, memeClaimLevel: 20 };
    expect(MARKET_MEME_FREE).toBe('meme:1');
    expect(goldNeed(state)).toBe(40);
    expect(groupNeed(state)).toBe(40);
    expect(memeNeed(state)).toBe(40);
  });

  it('recovers legacy goldClaims and rejects negative/invalid groupClaimLevel and memeClaimLevel', () => {
    expect(readGoldClaimLevel({ goldClaims: 3 })).toBe(30);
    expect(readGoldClaimLevel({ goldClaimLevel: 40, goldClaims: 2 })).toBe(40);
    expect(readGroupClaimLevel({ groupClaimLevel: 20 })).toBe(20);
    expect(readGroupClaimLevel({ groupClaimLevel: -5 })).toBe(0);
    expect(readGroupClaimLevel(null)).toBe(0);
    expect(readMemeClaimLevel({ memeClaimLevel: 40 })).toBe(40);
    expect(readMemeClaimLevel({ memeClaimLevel: -1 })).toBe(0);
    expect(readMemeClaimLevel(null)).toBe(0);
  });

  it('ships 50 curated meme cards with 1-to-1 profiles, valid occupation codes, and unique IDs', () => {
    expect(MEME_ROWS_RAW).toHaveLength(50);
    expect(MEME_SPEC).toHaveLength(50);
    expect(MEME_OCCUPATION_CODES).toHaveLength(50);
    const memeIds = MEME_ROWS_RAW.map((r: unknown[]) => unmaskHistoricalId(r[0] as number));
    const uniqueMemeIds = new Set(memeIds);
    expect(uniqueMemeIds.size).toBe(50);
    const allIds = HISTORICAL_ROWS_ALL.map((r: unknown[]) => r[0] as number);
    expect(new Set(allIds).size).toBe(allIds.length);
    for (const id of memeIds) {
      expect(Object.hasOwn(MEME_PROFILES, String(id))).toBe(true);
    }
    for (const code of MEME_OCCUPATION_CODES) {
      expect(HISTORICAL_OCCUPATION_NAMES[code]).toBeTruthy();
    }
    expect(MEME_EN_WORDS['网络迷因包']).toBe('Internet Meme Pack');
  });

  it('computes basic cooldown remainder and formats countdown cleanly', () => {
    const now = 1_000_000;
    expect(baseLeft({ baseAt: now - 60_000 }, now)).toBe(4 * 60 * 1000);
    expect(baseLeft({ baseAt: now - BASE_CD - 1 }, now)).toBe(0);
    expect(formatCountdown(125)).toBe('00:02:05');
    expect(formatCountdown(0)).toBe('00:00:00');
  });
});
