import { levelOdds } from './level-odds';
import type { ShelfCategory } from './types';

const LV1_N_PROB = levelOdds(1)[0];

export interface ColdStreakInfo {
  count: number;
  /** Percentage increase in high-rarity (SSR) chance when the streak breaks, e.g. 85 -> "+85%". */
  breakoutPct: number;
  stage: 'calm' | 'tense' | 'peak';
}

/**
 * Adjusts base-pack rarity weights during an active N-only streak (`dryCount >= 1`).
 *
 * Design:
 * - At dry=1: N probability steps halfway toward Lv.1 base rate (79.33%).
 * - At dry>=2: N probability stabilizes at Lv.1 base rate (79.33%), giving high-level
 *   players the same ~192-215 pack expectation for the 16-N "非酋" trophy as Lv.1.
 * - Simultaneously, conditional SR/SSR/UR shares inside the R+ breakout slice scale up
 *   proportionally to both streak length (capped at 16) and level deferral so long-term
 *   SR/SSR/UR expected value stays conserved across Lv.1–Lv.200+.
 */
export function coldStreakWeights(
  baseWeights: readonly number[],
  lv: number,
  dryCount: number,
): number[] {
  const dry = Math.max(0, Math.floor(dryCount || 0));
  if (dry <= 0 || baseWeights.length !== 5 || baseWeights[0] <= 0) {
    return baseWeights.slice();
  }
  const base = levelOdds(lv);
  const targetN = dry === 1 ? Math.max(base[0], 0.5 * (base[0] + LV1_N_PROB)) : Math.max(base[0], LV1_N_PROB);
  const rawDefer = targetN > base[0] ? (1 - base[0]) / (1 - targetN) - 1 : 0;
  // Give even Lv.1 players a gentle breakout surge once dry >= 3 without altering P(N).
  const defer = dry >= 3 ? Math.max(0.12, rawDefer) : rawDefer;
  if (defer <= 0 && targetN <= base[0]) {
    return baseWeights.slice();
  }
  const d = Math.min(dry, 16);
  const wR = base[1];
  const wSR = base[2] * (1 + defer * (0.28 * d));
  const wSSR = base[3] * (1 + defer * (0.32 * d));
  const wUR = base[4] * (1 + defer * (0.36 * d));
  const rPlusTotal = wR + wSR + wSSR + wUR;
  const rem = 1 - targetN;
  const probs = [
    targetN,
    (rem * wR) / rPlusTotal,
    (rem * wSR) / rPlusTotal,
    (rem * wSSR) / rPlusTotal,
    (rem * wUR) / rPlusTotal,
  ];
  const totalBase = baseWeights.reduce((sum, w) => sum + w, 0) || 1;
  return probs.map((p) => p * totalBase);
}

/**
 * Returns compact UI metadata for an active cold streak (`dryCount >= 2`),
 * or null when no indicator should be shown.
 */
export function coldStreakInfo(dryCount: number, lv: number): ColdStreakInfo | null {
  const count = Math.max(0, Math.floor(dryCount || 0));
  if (count < 2) return null;
  const base = levelOdds(lv);
  const adj = coldStreakWeights(base, lv, count);
  const baseSsrShare = base[3] / Math.max(1e-9, 1 - base[0]);
  const adjSsrShare = adj[3] / Math.max(1e-9, 1 - adj[0]);
  const breakoutPct = Math.max(0, Math.round((adjSsrShare / Math.max(1e-9, baseSsrShare) - 1) * 100));
  const stage: ColdStreakInfo['stage'] = count >= 12 ? 'peak' : count >= 8 ? 'tense' : 'calm';
  return { count, breakoutPct, stage };
}

export interface SmartShelfContext {
  openedKinds: ReadonlySet<string>;
  tenCount: number;
  pastCount: number;
  namesakeCount: number;
}

/**
 * Computes a gentle smart weight for a shelf pack kind so players organically encounter
 * unopened packs (尝鲜) and scarce purple-shelf trophy packs (豪气/前世/同名) without menus.
 */
export function smartShelfKindWeight(kind: string, category: ShelfCategory, ctx: SmartShelfContext): number {
  let weight = 1;
  if (!ctx.openedKinds.has(kind)) {
    weight *= category === 'normal' ? 2.4 : 2.0;
  }
  if (category === 'purple') {
    if (kind === 'mega' && ctx.tenCount < 30) weight *= 1.85;
    if (kind === 'past' && ctx.pastCount < 24) weight *= 1.7;
    if (kind === 'namesake' && ctx.namesakeCount < 24) weight *= 1.7;
  }
  return weight;
}

export function pickWeightedKind(
  candidates: readonly string[],
  category: ShelfCategory,
  ctx: SmartShelfContext,
  rng: () => number = Math.random,
): string {
  if (candidates.length <= 1) return candidates[0];
  let total = 0;
  const weights = candidates.map((k) => {
    const w = smartShelfKindWeight(k, category, ctx);
    total += w;
    return w;
  });
  let r = rng() * total;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}
