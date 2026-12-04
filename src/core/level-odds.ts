// Shared level-to-rarity probability curve matching src/engine/bootstrap-game.js.
const LEVEL_START = [40000, 10000, 400, 20, 1] as const;
const LEVEL_FULL = [1000, 500, 100, 10, 1] as const;
const LEVEL_REFERENCE = 100;

function originalLevelWeights(lv: number): number[] {
  const safeLv = Math.max(1, Math.floor(lv));
  const k = 0.045;
  const t = (1 - Math.exp(-k * (safeLv - 1))) / (1 - Math.exp(-k * (LEVEL_REFERENCE - 1)));
  return LEVEL_START.map((a, i) => a ** (1 - t) * LEVEL_FULL[i] ** t);
}

function weightShares(weights: number[]): number[] {
  const total = weights.reduce((sum, w) => sum + w, 0);
  return weights.map(w => w / total);
}

const LEVEL_REFERENCE_SHARES = weightShares([...LEVEL_FULL]);
const LEVEL_NEXT_SHARES = weightShares(originalLevelWeights(LEVEL_REFERENCE + 1));

const HIGH_LEVEL_CURVES = [0.1, 0.01, 0.001].map((target, i) => {
  const tier = i + 2;
  const start = LEVEL_REFERENCE_SHARES[tier];
  const gap = target - start;
  const rate = Math.log1p(-(LEVEL_NEXT_SHARES[tier] - start) / gap);
  return { start, gap, rate };
});

/** Returns exact [N, R, SR, SSR, UR] probabilities summing to 1 for a given player level. */
export function levelOdds(lv: number): [number, number, number, number, number] {
  const safeLv = Math.max(1, Math.floor(lv));
  const weights = originalLevelWeights(safeLv);
  const extra = safeLv - LEVEL_REFERENCE;
  if (extra <= 0) {
    const shares = weightShares(weights);
    return [shares[0], shares[1], shares[2], shares[3], shares[4]];
  }
  const rare = weightShares(weights)[1];
  const high = HIGH_LEVEL_CURVES.map(({ start, gap, rate }) => start - gap * Math.expm1(rate * extra));
  const common = Math.max(0, 1 - rare - high.reduce((sum, p) => sum + p, 0));
  return [common, rare, high[0], high[1], high[2]];
}

export function formatOddsPercent(prob: number): string {
  const pct = Math.max(0, prob * 100);
  if (pct >= 10) return `${pct.toFixed(1)}%`;
  if (pct >= 1) return `${pct.toFixed(2)}%`;
  if (pct >= 0.01) return `${pct.toFixed(3)}%`;
  return `${pct.toFixed(4)}%`;
}
