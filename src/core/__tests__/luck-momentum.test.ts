import { describe, expect, it } from 'vitest';
import { levelOdds } from '../level-odds';
import { coldStreakInfo, coldStreakWeights, smartShelfKindWeight } from '../luck-momentum';

function expectedStreak(pByDry: (d: number) => number, target: number): number {
  const A = new Array(target + 1).fill(0);
  const B = new Array(target + 1).fill(0);
  for (let k = target - 1; k >= 0; k--) {
    const p = pByDry(k);
    A[k] = 1 + p * A[k + 1];
    B[k] = p * B[k + 1] + (1 - p);
  }
  return A[0] / (1 - B[0]);
}

describe('luck-momentum native cold-streak balancing', () => {
  it('equalizes 16-N expectation across Lv.1 to Lv.200 within a fair ~192-220 pack band', () => {
    for (const lv of [1, 30, 100, 200]) {
      const e16 = expectedStreak((d) => {
        const w = coldStreakWeights(levelOdds(lv), lv, d);
        return w[0] / w.reduce((a, b) => a + b, 0);
      }, 16);
      expect(e16).toBeGreaterThanOrEqual(190);
      expect(e16).toBeLessThanOrEqual(225);
    }
  });

  it('conserves long-term SSR and UR expected value across Lv.1 to Lv.200', () => {
    for (const lv of [1, 10, 30, 100, 200]) {
      const base = levelOdds(lv);
      const pis = [1];
      for (let k = 0; k < 70; k++) {
        const w = coldStreakWeights(base, lv, k);
        const pN = w[0] / w.reduce((a, b) => a + b, 0);
        pis.push(pis[pis.length - 1] * pN);
      }
      const z = pis.reduce((a, b) => a + b, 0);
      const avg = [0, 0, 0, 0, 0];
      for (let k = 0; k < pis.length; k++) {
        const w = coldStreakWeights(base, lv, k);
        const s = w.reduce((a, b) => a + b, 0);
        for (let t = 0; t < 5; t++) avg[t] += (pis[k] / z) * (w[t] / s);
      }
      expect(avg[3] / base[3]).toBeGreaterThan(0.95);
      expect(avg[3] / base[3]).toBeLessThan(1.15);
      expect(avg[4] / base[4]).toBeGreaterThan(0.95);
      expect(avg[4] / base[4]).toBeLessThan(1.18);
    }
  });

  it('returns null info below 2 consecutive N and escalates stage cleanly', () => {
    expect(coldStreakInfo(0, 100)).toBeNull();
    expect(coldStreakInfo(1, 100)).toBeNull();
    const warm = coldStreakInfo(4, 100)!;
    expect(warm.stage).toBe('calm');
    expect(warm.breakoutPct).toBeGreaterThan(30);
    expect(coldStreakInfo(8, 100)?.stage).toBe('tense');
    expect(coldStreakInfo(13, 100)?.stage).toBe('peak');
  });

  it('boosts unopened packs and unfinished purple trophy packs in smart shelf weights', () => {
    const ctx = { openedKinds: new Set(['cn', 'superRare']), tenCount: 4, pastCount: 24, namesakeCount: 3 };
    expect(smartShelfKindWeight('jp', 'normal', ctx)).toBeGreaterThan(smartShelfKindWeight('cn', 'normal', ctx));
    expect(smartShelfKindWeight('mega', 'purple', ctx)).toBeGreaterThan(smartShelfKindWeight('superRare', 'purple', ctx));
    expect(smartShelfKindWeight('namesake', 'purple', ctx)).toBeGreaterThan(smartShelfKindWeight('past', 'purple', ctx));
  });
});
