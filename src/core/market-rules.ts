import type { MarketState, ShelfCategory } from './types';

export const SHELF_INTERVAL = 3 * 60 * 1000;
export const BASE_GIFT = 'base:1';
export const BASE_GIFT_N = 5;
export const BASE_CD = 5 * 60 * 1000;
export const MARKET_FREE = 'goldFamous:1';
export const MARKET_GROUP_FREE = 'group:1';
export const MARKET_MEME_FREE = 'meme:1';
export const MARKET_HOK_FREE = 'hok:1';
export const MARKET_HOK_FIRST_N = 5;
export const MARKET_HOK_MILESTONE_N = 3;

export const SHELF_WEIGHTS: ReadonlyArray<readonly [number, ShelfCategory]> = [
  [30, 'normal'],
  [12, 'blue'],
  [6, 'purple'],
  [2, 'gold'],
];

export const SHELF_TIER: Readonly<Record<ShelfCategory, number>> = {
  normal: 0,
  blue: 1,
  purple: 2,
  gold: 3,
};

export function dayKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function shelfSlot(now: number): number {
  return Math.floor(now / SHELF_INTERVAL);
}

export function slotKey(now: number): string {
  return '3m#' + shelfSlot(now);
}

export function readGoldClaimLevel(m: Partial<MarketState> | null | undefined): number {
  if (!m) return 0;
  if (typeof m.goldClaimLevel === 'number' && Number.isSafeInteger(m.goldClaimLevel) && m.goldClaimLevel >= 0) {
    return m.goldClaimLevel;
  }
  return typeof m.goldClaims === 'number' && Number.isSafeInteger(m.goldClaims) && m.goldClaims >= 0
    ? m.goldClaims * 10
    : 0;
}

export function readGroupClaimLevel(m: Partial<MarketState> | null | undefined): number {
  if (!m) return 0;
  return typeof m.groupClaimLevel === 'number' && Number.isSafeInteger(m.groupClaimLevel) && m.groupClaimLevel >= 0
    ? m.groupClaimLevel
    : 0;
}

export function readMemeClaimLevel(m: Partial<MarketState> | null | undefined): number {
  if (!m) return 0;
  return typeof m.memeClaimLevel === 'number' && Number.isSafeInteger(m.memeClaimLevel) && m.memeClaimLevel >= 0
    ? m.memeClaimLevel
    : 0;
}

export function readHokClaimLevel(m: Partial<MarketState> | null | undefined): number {
  if (!m) return 0;
  return typeof m.hokClaimLevel === 'number' && Number.isSafeInteger(m.hokClaimLevel) && m.hokClaimLevel >= 0
    ? m.hokClaimLevel
    : 0;
}

export function milestoneNeed(last: number): number {
  if (last < 10) return 10;
  if (last < 100) return Math.min(100, 20 * (Math.floor(last / 20) + 1));
  if (last < 250) return Math.min(250, 100 + 30 * (Math.floor((last - 100) / 30) + 1));
  if (last < 500) return Math.min(500, 250 + 50 * (Math.floor((last - 250) / 50) + 1));
  return 500 + 100 * (Math.floor((last - 500) / 100) + 1);
}

export function goldNeed(m: Partial<MarketState>): number {
  return milestoneNeed(m.goldClaimLevel ?? 0);
}

export function groupNeed(m: Partial<MarketState>): number {
  return milestoneNeed(m.groupClaimLevel ?? 0);
}

export function memeNeed(m: Partial<MarketState>): number {
  return milestoneNeed(m.memeClaimLevel ?? 0);
}

/** First claim unlocks immediately at Lv.1 (5 starter packs); subsequent claims follow standard milestones. */
export function hokNeed(m: Partial<MarketState>): number {
  const last = m.hokClaimLevel ?? 0;
  return last === 0 ? 1 : milestoneNeed(last);
}

export function baseLeft(m: Partial<MarketState>, now: number = Date.now()): number {
  return Math.max(0, (m.baseAt ?? 0) + BASE_CD - now);
}

export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60]
    .map((v) => String(v).padStart(2, '0'))
    .join(':');
}
