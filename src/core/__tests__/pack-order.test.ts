import { describe, expect, it } from 'vitest';
import {
  isMultiEligiblePack,
  isSingleOnlyPack,
  orderOwnedPacks,
  pickNextPackAfterMulti,
} from '../pack-order';

describe('pack-order', () => {
  it('identifies single-only name packs and multi-eligible counts', () => {
    expect(isSingleOnlyPack('past:1')).toBe(true);
    expect(isSingleOnlyPack('namesake:1')).toBe(true);
    expect(isSingleOnlyPack('base:1')).toBe(false);

    expect(isMultiEligiblePack('asia:3', 2)).toBe(true);
    expect(isMultiEligiblePack('asia:3', 1)).toBe(false);
    expect(isMultiEligiblePack('past:1', 5)).toBe(false);
  });

  it('prioritizes multi-pullable packs by descending count when multi-draw is enabled', () => {
    const packs = {
      'gold:1': 1,
      'past:1': 4,
      'asia:3': 3,
      'base:1': 3,
      'europe:3': 6,
      'jp:5': 1,
      'cn:3': 2,
    };

    expect(orderOwnedPacks(packs, { prioritizeMulti: true })).toEqual([
      'europe:3', // 6 (multi)
      'base:1',   // 3 (multi, base:1 wins tie)
      'asia:3',   // 3 (multi)
      'cn:3',     // 2 (multi)
      'gold:1',   // 1 (single)
      'past:1',   // 4 (single-only name pack)
      'jp:5',     // 1 (single)
    ]);
  });

  it('preserves original base-first acquisition order when multi-draw is disabled', () => {
    const packs = {
      'gold:1': 1,
      'asia:3': 5,
      'base:1': 1,
      'europe:3': 8,
    };
    expect(orderOwnedPacks(packs, { prioritizeMulti: false })).toEqual([
      'base:1',
      'gold:1',
      'asia:3',
      'europe:3',
    ]);
  });

  it('auto-chains to the next multi-eligible pack when current stack empties or drops to 1', () => {
    // Still >= 2 left on current pack -> keep finishing current stack
    expect(
      pickNextPackAfterMulti({ 'base:1': 4, 'asia:3': 8 }, 'base:1', true),
    ).toBe('base:1');

    // Dropped to 1 pack left on base:1, while asia:3 has 5 -> auto-chain to asia:3!
    expect(
      pickNextPackAfterMulti({ 'base:1': 1, 'gold:1': 1, 'asia:3': 5, 'cn:3': 3 }, 'base:1', true),
    ).toBe('asia:3');

    // Emptied base:1 -> skip gold:1 (1) and past:1 (3, single-only), chain to cn:3 (3)
    expect(
      pickNextPackAfterMulti({ 'gold:1': 1, 'past:1': 3, 'cn:3': 3 }, 'base:1', true),
    ).toBe('cn:3');

    // No multi-eligible packs left anywhere -> keep remaining 1 on base:1
    expect(
      pickNextPackAfterMulti({ 'base:1': 1, 'gold:1': 1 }, 'base:1', true),
    ).toBe('base:1');
  });
});
