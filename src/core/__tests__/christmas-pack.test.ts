import { describe, expect, it } from 'vitest';
import {
  XMAS_CARD_COUNT,
  XMAS_CARDS,
  XMAS_ID_BASE,
  countOwnedXmasCards,
  drawXmasCard,
  getXmasPersonById,
  isXmasId,
  xmasCardKey,
} from '../christmas-pack';

describe('christmas-pack 5-card limited set', () => {
  it('defines 5 distinct Christmas cards in the 920_000_000_000 namespace', () => {
    expect(XMAS_CARD_COUNT).toBe(5);
    const ids = new Set(XMAS_CARDS.map((c) => c.id));
    const serials = new Set(XMAS_CARDS.map((c) => c.serial));
    expect(ids.size).toBe(5);
    expect(serials.size).toBe(5);
    for (const c of XMAS_CARDS) {
      expect(isXmasId(c.id)).toBe(true);
      const p = getXmasPersonById(c.id);
      expect(p).not.toBeNull();
      expect(p?.isXmas).toBe(true);
      expect(p?.xmasSerial).toBe(c.serial);
      expect(p?.attributes).toHaveLength(6);
      expect(p?.tags.length).toBeGreaterThanOrEqual(3);
    }
    expect(isXmasId(XMAS_ID_BASE + 99)).toBe(false);
    expect(isXmasId(12345)).toBe(false);
  });

  it('guarantees zero duplicates until all 5 cards are collected', () => {
    const owned = new Set<string>();
    let seed = 0.17;
    const rng = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    for (let i = 0; i < 5; i++) {
      const drawn = drawXmasCard(owned, rng);
      const key = `${drawn.id}:0`;
      expect(owned.has(key)).toBe(false);
      owned.add(key);
    }
    expect(owned.size).toBe(5);
    expect(countOwnedXmasCards([...owned, '100001:240', `${XMAS_ID_BASE + 1}:0`])).toBe(5);

    // 6th draw falls back cleanly to the 5-card pool without throwing
    const extra = drawXmasCard(owned, rng);
    expect(isXmasId(extra.id)).toBe(true);
    expect(xmasCardKey(extra.xmasCard)).toBe(`${extra.id}:0`);
  });
});
