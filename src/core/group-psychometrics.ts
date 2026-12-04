import { GROUP_ID_BASE, GROUP_QUESTIONS } from '../data/group-questions';
import type { GroupMemberRecord } from './types';

const TAU = Math.PI * 2;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export function strHash32(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function hashNormal(seedStr: string): number {
  const h1 = strHash32(seedStr + '#u1');
  const h2 = strHash32(seedStr + '#u2');
  const u1 = Math.max(1e-7, (h1 + 1) / 4294967297);
  const u2 = (h2 + 1) / 4294967297;
  return clamp(Math.sqrt(-2 * Math.log(u1)) * Math.cos(TAU * u2), -3, 3);
}

export function normalTailProb(z: number): number {
  const x = z / Math.SQRT2;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const erfcAbs =
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) *
    Math.exp(-ax * ax);
  const tail = x >= 0 ? 0.5 * erfcAbs : 1 - 0.5 * erfcAbs;
  return Math.max(1e-11, Math.min(1 - 1e-11, tail));
}

export function groupRosterSig(roster: GroupMemberRecord[]): string {
  return roster
    .map(
      (r) =>
        `${r.uid}:${r.name}:${r.role || ''}:${r.birthday || ''}:${r.mbti || ''}:${r.wish || ''}:${r.answers?.join(',')}:${r.avatar?.mode || ''}:${r.avatar?.qq || ''}:${r.avatar?.scene || ''}:${r.avatar?.sky ?? ''}:${r.avatar?.head || ''}:${r.avatar?.hair || ''}:${r.avatar?.cloth || ''}:${r.avatar?.hat || ''}:${r.avatar?.glasses ? 1 : 0}:${r.avatar?.item || ''}`,
    )
    .join('|');
}

export interface GroupPsychometricDeps {
  totalPopulation: number;
  attributeNames: readonly string[];
  tierForRank: (rank: number) => number;
  tierX: readonly number[];
  abilityIndexByName: Map<string, number>;
}

const TIER_SCORE_BANDS: ReadonlyArray<readonly [number, number]> = [
  [36, 96],
  [100, 118],
  [120, 138],
  [140, 158],
  [162, 186],
];

const EXTRA_TALENT_BY_DIM: ReadonlyArray<readonly [string, string]> = [
  ['耐力', '爆发力'],
  ['抽象思维', '创意联想'],
  ['共情', '抗压力'],
  ['感染力', '幽默感'],
  ['色彩感', '节奏感'],
  ['好奇心', '直觉'],
];

export function computeGroupCardsPure(
  roster: GroupMemberRecord[],
  deps: GroupPsychometricDeps,
): Map<number, Record<string, unknown>> {
  const result = new Map<number, Record<string, unknown>>();
  if (!roster.length) return result;

  const rawList = roster.map((rec) => {
    const ans = rec.answers || [];
    const R = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 12; i++) {
      const q = GROUP_QUESTIONS[i];
      const v = clamp(Number(ans[i]) || 2, 1, 4);
      R[q.dim!] += v;
    }
    for (let i = 12; i < 18; i++) {
      const q = GROUP_QUESTIONS[i];
      const pickIdx = Number(ans[i]) === 1 ? 1 : 0;
      const win = q.pair![pickIdx];
      const lose = q.pair![1 - pickIdx];
      R[win] += 1.5;
      R[lose] -= 0.5;
    }
    const luckSeed = String(rec.avatar?.qq || rec.name || rec.uid);
    R[5] = 0.75 * R[5] + 0.25 * (6.0 + 2.15 * (rec.deterministic?.luck ?? hashNormal(luckSeed)));
    const q19 = clamp(ans[18] === undefined || ans[18] === null ? 1 : Number(ans[18]), 0, 3);
    const meanR = R.reduce((a, b) => a + b, 0) / 6;
    const compressed = q19 === 0 && meanR > 8.2;
    const Rp = compressed ? R.map((v) => 6.0 + (v - 6.0) * 0.82) : R.slice();
    const q20 = clamp(ans[19] === undefined || ans[19] === null ? 0 : Number(ans[19]), 0, 5);
    return { rec, Rp, q19, q20, compressed };
  });

  const N = rawList.length;
  const mu0 = 6.0;
  const sd0 = 2.15;
  const mu = [mu0, mu0, mu0, mu0, mu0, mu0];
  const sd = [sd0, sd0, sd0, sd0, sd0, sd0];
  if (N >= 15) {
    const alpha = Math.min(0.6, (N - 15) / 45);
    for (let d = 0; d < 6; d++) {
      const vals = rawList.map((x) => x.Rp[d]);
      const gMean = vals.reduce((a, b) => a + b, 0) / N;
      const gVar = vals.reduce((a, v) => a + (v - gMean) ** 2, 0) / N;
      mu[d] = (1 - alpha) * mu0 + alpha * gMean;
      sd[d] = Math.sqrt((1 - alpha) * sd0 * sd0 + alpha * Math.max(gVar, 0.64));
    }
  }

  const scored = rawList.map((item) => {
    const attrs: Array<{ name: string; score: number; rank: number; scoreRank: number; tier: number; z: number }> = [];
    const ps: number[] = [];
    for (let d = 0; d < 6; d++) {
      const z = (item.Rp[d] - mu[d]) / sd[d];
      const stat = clamp(Math.round(55 + 18 * z), 1, 199);
      const p = normalTailProb(z);
      const rank = Math.max(1, Math.round(deps.totalPopulation * p));
      const aTier = deps.tierForRank(rank);
      ps.push(p);
      attrs.push({ name: deps.attributeNames[d], score: stat, rank, scoreRank: rank, tier: aTier, z });
    }
    const q20Flavor = item.rec.deterministic?.flavor[item.q20] ??
      0.015 + ((strHash32(item.rec.name + ':' + item.q20) % 16) / 1000);
    const rarityIndex = -(ps.reduce((sum, p) => sum + Math.log10(p), 0) / 6) + q20Flavor;
    return { ...item, attrs, rarityIndex };
  });

  const sortedIdx = scored.map((_, i) => i).sort((a, b) => scored[b].rarityIndex - scored[a].rarityIndex);
  const tiers = new Array<number>(N).fill(0);
  if (N >= 10) {
    sortedIdx.forEach((origIdx, pos) => {
      const pct = (pos + 0.5) / N;
      tiers[origIdx] = pct <= 0.05 ? 4 : pct <= 0.15 ? 3 : pct <= 0.35 ? 2 : pct <= 0.7 ? 1 : 0;
    });
  } else {
    scored.forEach((s, i) => {
      const ri = s.rarityIndex;
      tiers[i] = ri >= 1.45 ? 4 : ri >= 1.08 ? 3 : ri >= 0.78 ? 2 : ri >= 0.52 ? 1 : 0;
    });
  }

  scored.forEach((item, i) => {
    const tier = tiers[i];
    const [sLo, sHi] = TIER_SCORE_BANDS[tier];
    const normRI = clamp((item.rarityIndex - 0.25) / 1.65, 0, 1);
    const score = clamp(Math.round(sLo + (sHi - sLo) * normRI), sLo, sHi);
    const id = GROUP_ID_BASE + item.rec.uid;
    const maxAttrTier = Math.max(1, ...item.attrs.map((a) => a.tier));
    const tags: Array<{ i: number; rank: number; tier: number }> = [
      { i: 10000 + 4 + item.q20, rank: 1, tier: Math.max(tier, maxAttrTier) },
      { i: 10000 + item.q19, rank: 1, tier: item.compressed ? Math.max(2, tier) : Math.min(tier, 2) },
    ];
    const bestDim = item.attrs.reduce((bi, a, di) => (a.z > item.attrs[bi].z ? di : bi), 0);
    if (item.attrs[bestDim].z >= 0.95) {
      const pool = EXTRA_TALENT_BY_DIM[bestDim];
      const abName = pool[(item.rec.deterministic?.talent ?? item.rec.uid) % pool.length];
      const abIdx = deps.abilityIndexByName.get(abName);
      if (abIdx !== undefined) {
        const a = item.attrs[bestDim];
        tags.push({ i: abIdx, rank: a.rank, tier: Math.max(1, a.tier) });
      }
    }
    const person = {
      id,
      isGroup: true,
      groupUid: item.rec.uid,
      name: item.rec.name,
      role: item.rec.role || '',
      place: '群友限定',
      nation: '群友限定',
      region: '东亚',
      profile: 'chinaModern',
      era: '',
      birth: 2000,
      month: 0,
      year: 2026,
      age: 240,
      life: null,
      remaining: null,
      maxAge: 240,
      female: Boolean(item.rec.avatar?.female),
      birthday: item.rec.birthday || '',
      mbti: item.rec.mbti || '',
      wish: item.rec.wish || '',
      wishKind: 'group',
      wishId: 0,
      avatar: item.rec.avatar || { mode: 'custom', scene: 'modern', sky: 0 },
      attributes: item.attrs,
      tags,
      x: deps.tierX[tier] * 0.5,
      score,
      tier,
      art: 'modern',
    };
    result.set(id, person);
  });

  return result;
}
