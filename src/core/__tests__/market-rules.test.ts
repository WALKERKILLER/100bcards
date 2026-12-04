import { describe, expect, it } from 'vitest';
import {
  BASE_CD,
  SHELF_INTERVAL,
  baseLeft,
  formatCountdown,
  goldNeed,
  groupNeed,
  milestoneNeed,
  readGoldClaimLevel,
  readGroupClaimLevel,
  slotKey,
} from '../market-rules';

describe('market-rules', () => {
  it('uses a shortened 3-minute shelf interval and 5-minute basic cooldown', () => {
    expect(SHELF_INTERVAL).toBe(3 * 60 * 1000);
    expect(BASE_CD).toBe(5 * 60 * 1000);
    expect(slotKey(0)).toBe('3m#0');
    expect(slotKey(SHELF_INTERVAL * 7 + 500)).toBe('3m#7');
  });

  it('matches goldFamous and group milestone ladders identically', () => {
    const seq = [0, 10, 20, 40, 80, 100, 130, 250, 500].map(milestoneNeed);
    expect(seq).toEqual([10, 20, 40, 60, 100, 130, 160, 300, 600]);
    const state = { goldClaimLevel: 20, groupClaimLevel: 20 };
    expect(goldNeed(state)).toBe(40);
    expect(groupNeed(state)).toBe(40);
  });

  it('recovers legacy goldClaims and rejects negative/invalid groupClaimLevel', () => {
    expect(readGoldClaimLevel({ goldClaims: 3 })).toBe(30);
    expect(readGoldClaimLevel({ goldClaimLevel: 40, goldClaims: 2 })).toBe(40);
    expect(readGroupClaimLevel({ groupClaimLevel: 20 })).toBe(20);
    expect(readGroupClaimLevel({ groupClaimLevel: -5 })).toBe(0);
    expect(readGroupClaimLevel(null)).toBe(0);
  });

  it('computes basic cooldown remainder and formats countdown cleanly', () => {
    const now = 1_000_000;
    expect(baseLeft({ baseAt: now - 60_000 }, now)).toBe(4 * 60 * 1000);
    expect(baseLeft({ baseAt: now - BASE_CD - 1 }, now)).toBe(0);
    expect(formatCountdown(125)).toBe('00:02:05');
    expect(formatCountdown(0)).toBe('00:00:00');
  });
});
