/**
 * Honor of Kings Pack (王者卡包) pure domain core.
 *
 * Data provenance: skin/hero catalog, combat profiles, voice lines, and pack
 * emblem assets derive from public official Honor of Kings web data
 * (pvp.qq.com / game.gtimg.cn) cross-referenced with community metadata
 * (lengyibai/wzry-database), normalized via scripts/build-hok-skins.py.
 */
import rawCatalog from '../data/hok-skins.json';
import type { HokSkinCard } from '../engine/hok-portrait';

export const HOK_ID_BASE = 910_000_000_000;
export const HOK_LUCK_CAP = 60;
export const HOK_UPGRADE_CHANCE = 0.14;
export const HOK_SHARDS_BY_TIER: readonly number[] = [1, 2, 5, 12, 30];
export const HOK_SHOP_COST_BY_TIER: readonly number[] = [15, 28, 68];
export const HOK_PACK_WEIGHTS: readonly number[] = [220, 320, 290, 140, 30];

export const HOK_SKINS: readonly HokSkinCard[] = rawCatalog.skins as HokSkinCard[];
export const HOK_SKIN_COUNT = HOK_SKINS.length;
export const HOK_HERO_COUNT = rawCatalog.heroCount;

export function hokPersonId(heroId: number, skinIndex: number): number {
  return HOK_ID_BASE + heroId * 100 + skinIndex;
}

export function isHokId(id: number): boolean {
  return Number.isInteger(id) && id >= HOK_ID_BASE && id < HOK_ID_BASE + 1_000_000;
}

export function hokCardKey(skin: Pick<HokSkinCard, 'heroId' | 'skinIndex'>): string {
  return `${hokPersonId(skin.heroId, skin.skinIndex)}:0`;
}

export function hokSerial(skin: Pick<HokSkinCard, 'heroId' | 'skinIndex'>): string {
  return `HOK·${String(skin.heroId).padStart(3, '0')}-${String(skin.skinIndex).padStart(2, '0')}`;
}

const skinByPersonId = new Map<number, HokSkinCard>();
const skinsByTier: HokSkinCard[][] = [[], [], [], [], []];
const skinsByHero = new Map<number, HokSkinCard[]>();

for (const skin of HOK_SKINS) {
  skinByPersonId.set(hokPersonId(skin.heroId, skin.skinIndex), skin);
  skinsByTier[skin.tier].push(skin);
  let list = skinsByHero.get(skin.heroId);
  if (!list) {
    list = [];
    skinsByHero.set(skin.heroId, list);
  }
  list.push(skin);
}

export function getHokSkinByPersonId(id: number): HokSkinCard | null {
  return skinByPersonId.get(id) ?? null;
}

export function getHokUrSkins(): readonly HokSkinCard[] {
  return skinsByTier[4];
}

// Match bootstrap-game.js RADAR_ATTRIBUTE_ORDER = [0, 1, 2, 3, 5, 4]
// Axes rendered clockwise from top: 输出(0), 技能(1), 团战(2), 生存(3), 操作(5), 机动(4)
const HOK_AXIS_NAMES = ['输出', '技能', '团战', '生存', '机动', '操作'] as const;
// baseStats in hok-skins.json is [0:生存, 1:输出, 2:技能, 3:操作, 4:机动, 5:团战]
const HOK_BASE_MAP = [1, 2, 5, 0, 4, 3] as const;

function hashSkinId(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

export interface HokRadarAttribute {
  name: string;
  score: number;
  rank: number;
  tier: number;
}

export interface HokPersonCard {
  id: number;
  age: number;
  name: string;
  tier: 0 | 1 | 2 | 3 | 4;
  score: number;
  isHok: true;
  hokSkin: HokSkinCard;
  hokSerial: string;
  female: boolean;
  place: string;
  nation: string;
  era: string;
  birth: number;
  year: number;
  life: null;
  remaining: null;
  role: string;
  wish: string;
  wishId: number;
  attributes: HokRadarAttribute[];
  tags: Array<{ label: string; tier: number }>;
  x: number;
}

const personCache = new Map<number, HokPersonCard>();

export function hokSkinToPerson(skin: HokSkinCard): HokPersonCard {
  const pid = hokPersonId(skin.heroId, skin.skinIndex);
  const cached = personCache.get(pid);
  if (cached) return cached;

  const tierBonus = [0, 3, 6, 10, 14][skin.tier];
  const h = hashSkinId(skin.id);
  const baseStats = skin.baseStats ?? [50, 50, 50, 50, 50, 50];

  const attributes: HokRadarAttribute[] = HOK_AXIS_NAMES.map((name, idx) => {
    const base = baseStats[HOK_BASE_MAP[idx]] ?? 50;
    const jitter = ((h >>> (idx * 4)) & 7) - 3;
    const weightedBonus = base >= 65 ? tierBonus : Math.round(tierBonus * 0.45);
    const score = Math.max(18, Math.min(100, Math.round(base + weightedBonus + jitter)));
    const tier = score >= 95 ? 4 : score >= 86 ? 3 : score >= 76 ? 2 : score >= 66 ? 1 : 0;
    const rank = Math.max(1, Math.round((100 - score) * 1_000_000_000));
    return { name, score, rank, tier };
  });

  const avgCombat = attributes.reduce((sum, a) => sum + a.score, 0) / attributes.length;
  const tierFloor = [52, 64, 76, 87, 94][skin.tier];
  const score = Math.max(tierFloor, Math.min(100, Math.round(avgCombat * 0.45 + tierFloor * 0.62)));

  const tags: Array<{ label: string; tier: number }> = [{ label: skin.tag, tier: skin.tier }];
  for (const sp of (skin.specialties ?? []).slice(0, 2)) {
    if (sp && !tags.some((t) => t.label === sp)) {
      tags.push({ label: sp, tier: Math.max(1, Math.min(3, skin.tier)) });
    }
  }
  if (tags.length < 2) {
    tags.push({ label: skin.lane, tier: Math.max(0, skin.tier - 1) });
  }

  const year = skin.release && /^\d{4}/.test(skin.release) ? Number(skin.release.slice(0, 4)) : 2025;
  const person: HokPersonCard = {
    id: pid,
    age: 0,
    name: skin.name,
    tier: skin.tier,
    score,
    isHok: true,
    hokSkin: skin,
    hokSerial: hokSerial(skin),
    female: skin.female,
    place: skin.hero,
    nation: skin.hero,
    era: skin.series && skin.series !== skin.tag ? skin.series : skin.tag,
    birth: year,
    year,
    life: null,
    remaining: null,
    role: `${skin.lane} · ${skin.tag}`,
    wish: skin.wish,
    wishId: 0,
    attributes,
    tags,
    x: Infinity,
  };
  personCache.set(pid, person);
  return person;
}

export function getHokPersonById(id: number): HokPersonCard | null {
  const skin = getHokSkinByPersonId(id);
  return skin ? hokSkinToPerson(skin) : null;
}

export interface HokUpgradeInfo {
  fromName: string;
  fromTier: number;
  fromTag: string;
}

export interface HokDrawResult {
  skin: HokSkinCard;
  person: HokPersonCard;
  upgradedFrom: HokUpgradeInfo | null;
}

export function drawHokSkin(
  weights: readonly number[] = HOK_PACK_WEIGHTS,
  rng: () => number = Math.random,
  upgradeChance: number = HOK_UPGRADE_CHANCE,
): HokDrawResult {
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  let tier = 0;
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll < 0) {
      tier = i;
      break;
    }
  }
  const pool = skinsByTier[tier].length ? skinsByTier[tier] : HOK_SKINS;
  let skin = pool[Math.floor(rng() * pool.length)];
  let upgradedFrom: HokUpgradeInfo | null = null;

  // Quality upgrade proc (品质跃迁): R/SR/SSR has a chance to leap into a higher-tier skin of the SAME hero
  if (skin.tier >= 1 && skin.tier <= 3 && rng() < upgradeChance) {
    const heroSkins = skinsByHero.get(skin.heroId) ?? [];
    const higher = heroSkins.filter((s) => s.tier > skin.tier);
    if (higher.length > 0) {
      upgradedFrom = { fromName: skin.name, fromTier: skin.tier, fromTag: skin.tag };
      skin = higher[Math.floor(rng() * higher.length)];
    }
  }

  return { skin, person: hokSkinToPerson(skin), upgradedFrom };
}

export interface HokProgressState {
  shards: number;
  luck: number;
  crystals: number;
  shopSlot: string;
  shopOffers: number[]; // person IDs (hokPersonId)
  shopClaimed: number[]; // indices 0..3
}

export function defaultHokState(): HokProgressState {
  return { shards: 0, luck: 0, crystals: 0, shopSlot: '', shopOffers: [], shopClaimed: [] };
}

export function sanitizeHokState(raw: unknown): HokProgressState {
  if (!raw || typeof raw !== 'object') return defaultHokState();
  const r = raw as Record<string, unknown>;
  const int = (v: unknown, max: number) =>
    typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? Math.min(max, v) : 0;
  const shopOffers = Array.isArray(r.shopOffers)
    ? r.shopOffers.filter((id): id is number => typeof id === 'number' && isHokId(id) && skinByPersonId.has(id)).slice(0, 4)
    : [];
  const shopClaimed = Array.isArray(r.shopClaimed)
    ? [...new Set(r.shopClaimed.filter((i): i is number => typeof i === 'number' && Number.isInteger(i) && i >= 0 && i < 4))]
    : [];
  return {
    shards: int(r.shards, 1_000_000),
    luck: int(r.luck, HOK_LUCK_CAP - 1),
    crystals: int(r.crystals, 10_000),
    shopSlot: typeof r.shopSlot === 'string' ? r.shopSlot.slice(0, 24) : '',
    shopOffers,
    shopClaimed,
  };
}

export interface HokCardOutcome {
  key: string;
  isNew: boolean;
  shardsGained: number;
  upgradedFrom: HokUpgradeInfo | null;
}

export function applyHokDrawOutcome(
  state: HokProgressState,
  draws: ReadonlyArray<{ skin: HokSkinCard; upgradedFrom: HokUpgradeInfo | null }>,
  alreadyOwnedKeys: ReadonlySet<string>,
): {
  nextState: HokProgressState;
  shardsGained: number;
  crystalsGained: number;
  upgradeCount: number;
  outcomes: HokCardOutcome[];
} {
  const seen = new Set(alreadyOwnedKeys);
  let shardsGained = 0;
  let upgradeCount = 0;
  const outcomes: HokCardOutcome[] = [];

  for (const d of draws) {
    const key = hokCardKey(d.skin);
    const isNew = !seen.has(key);
    seen.add(key);
    const sg = isNew ? 0 : (HOK_SHARDS_BY_TIER[d.skin.tier] ?? 1);
    shardsGained += sg;
    if (d.upgradedFrom) upgradeCount++;
    outcomes.push({ key, isNew, shardsGained: sg, upgradedFrom: d.upgradedFrom });
  }

  const totalLuck = state.luck + draws.length;
  const crystalsGained = Math.floor(totalLuck / HOK_LUCK_CAP);
  const nextState: HokProgressState = {
    ...state,
    shards: state.shards + shardsGained,
    luck: totalLuck % HOK_LUCK_CAP,
    crystals: state.crystals + crystalsGained,
  };

  return { nextState, shardsGained, crystalsGained, upgradeCount, outcomes };
}

export function hokShopCost(skin: Pick<HokSkinCard, 'tier'>): number {
  return HOK_SHOP_COST_BY_TIER[skin.tier] ?? 68;
}

export function refreshHokShop(
  state: HokProgressState,
  slot: string,
  ownedKeys: ReadonlySet<string>,
  rng: () => number = Math.random,
): HokProgressState {
  if (state.shopSlot === slot && state.shopOffers.length > 0) return state;

  const picked: number[] = [];
  const pickedSet = new Set<number>();
  const pickFromTier = (tier: number) => {
    const candidates = skinsByTier[tier].filter((s) => {
      const pid = hokPersonId(s.heroId, s.skinIndex);
      return !pickedSet.has(pid) && !ownedKeys.has(`${pid}:0`);
    });
    if (!candidates.length) return false;
    const chosen = candidates[Math.floor(rng() * candidates.length)];
    const pid = hokPersonId(chosen.heroId, chosen.skinIndex);
    picked.push(pid);
    pickedSet.add(pid);
    return true;
  };

  // Ideal 4-slot mix: 1 N (伴生), 1 R (勇者), 2 SR (史诗) — prioritizing unowned!
  for (const t of [0, 1, 2, 2]) pickFromTier(t);
  // Fill any remaining slots from any unowned N/R/SR skins
  if (picked.length < 4) {
    const rest = [...skinsByTier[2], ...skinsByTier[1], ...skinsByTier[0]].filter((s) => {
      const pid = hokPersonId(s.heroId, s.skinIndex);
      return !pickedSet.has(pid) && !ownedKeys.has(`${pid}:0`);
    });
    while (picked.length < 4 && rest.length > 0) {
      const idx = Math.floor(rng() * rest.length);
      const chosen = rest.splice(idx, 1)[0];
      const pid = hokPersonId(chosen.heroId, chosen.skinIndex);
      picked.push(pid);
      pickedSet.add(pid);
    }
  }

  return { ...state, shopSlot: slot, shopOffers: picked, shopClaimed: [] };
}

export function redeemHokShopOffer(
  state: HokProgressState,
  offerIndex: number,
  ownedKeys: ReadonlySet<string>,
): { nextState: HokProgressState; skin: HokSkinCard; person: HokPersonCard; key: string; cost: number } | null {
  if (!Number.isInteger(offerIndex) || offerIndex < 0 || offerIndex >= state.shopOffers.length) return null;
  if (state.shopClaimed.includes(offerIndex)) return null;
  const pid = state.shopOffers[offerIndex];
  const skin = getHokSkinByPersonId(pid);
  if (!skin) return null;
  const key = `${pid}:0`;
  if (ownedKeys.has(key)) return null;
  const cost = hokShopCost(skin);
  if (state.shards < cost) return null;

  return {
    nextState: {
      ...state,
      shards: state.shards - cost,
      shopClaimed: [...state.shopClaimed, offerIndex],
    },
    skin,
    person: hokSkinToPerson(skin),
    key,
    cost,
  };
}

export function redeemHokCrystal(
  state: HokProgressState,
  personId: number,
  ownedKeys: ReadonlySet<string>,
): { nextState: HokProgressState; skin: HokSkinCard; person: HokPersonCard; key: string } | null {
  if (state.crystals < 1) return null;
  const skin = getHokSkinByPersonId(personId);
  if (!skin || skin.tier !== 4) return null;
  const key = `${personId}:0`;
  if (ownedKeys.has(key)) return null;

  return {
    nextState: { ...state, crystals: state.crystals - 1 },
    skin,
    person: hokSkinToPerson(skin),
    key,
  };
}

/* ---------- Honor of Kings Trophy Evaluators ---------- */
export const HOK_LANES = ['对抗路', '打野', '中路', '发育路', '游走'] as const;

const HOK_COUPLE_RE = /情侣|情人节|花嫁|猫狗|时之恋人|大圣娶亲|霸王别姬|挚爱/;
const HOK_ZODIAC_RE = /年限|生肖|龙年|蛇年|虎年|兔年|鼠年|牛年|猪年|狗年|鸡年|猴年|愿照|乘龙/;
const HOK_ESPORTS_RE = /FMVP|世冠|KPL|EWC/;
const HOK_COLLAB_RE = /联动|正版授权|柯南|死神|三丽鸥|诡秘|狐妖|冰雪奇缘|小黄鸭|小刘鸭|线条小狗|库里|慕夏|飞车|赞萌|高原三宝|神都洛阳/;

function skinTagText(skin: HokSkinCard): string {
  return `${skin.tag} ${skin.series} ${skin.name}`;
}

export function isHokCoupleSkin(skin: HokSkinCard): boolean {
  return HOK_COUPLE_RE.test(skinTagText(skin));
}

export function isHokZodiacYearSkin(skin: HokSkinCard): boolean {
  return HOK_ZODIAC_RE.test(skinTagText(skin));
}

export function isHokEsportsSkin(skin: HokSkinCard): boolean {
  return HOK_ESPORTS_RE.test(skinTagText(skin));
}

export function isHokCollabSkin(skin: HokSkinCard): boolean {
  return HOK_COLLAB_RE.test(skinTagText(skin));
}

export function hasAllFiveHokLanes(skins: ReadonlyArray<Pick<HokSkinCard, 'lane'>>): boolean {
  if (skins.length < 5) return false;
  const seen = new Set<string>();
  for (const s of skins) {
    if (s.lane) seen.add(s.lane);
  }
  return HOK_LANES.every((lane) => seen.has(lane));
}

export interface HokTrophyStats {
  total: number;
  laneMin: number;
  heroMax: number;
  heroFull: number;
  ur: number;
  couple: number;
  zodiac: number;
  esports: number;
  collab: number;
}

export function computeHokTrophyStats(keys: readonly string[]): HokTrophyStats {
  let total = 0;
  let ur = 0;
  let couple = 0;
  let zodiac = 0;
  let esports = 0;
  let collab = 0;
  const laneCounts: Record<string, number> = { 对抗路: 0, 打野: 0, 中路: 0, 发育路: 0, 游走: 0 };
  const heroCounts = new Map<number, number>();
  const seenPid = new Set<number>();

  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (!key || !key.startsWith('910')) continue;
    const colon = key.indexOf(':');
    const pid = Number(colon > 0 ? key.slice(0, colon) : key);
    if (!isHokId(pid) || seenPid.has(pid)) continue;
    const skin = skinByPersonId.get(pid);
    if (!skin) continue;
    seenPid.add(pid);
    total++;
    if (skin.tier === 4) ur++;
    if (laneCounts[skin.lane] !== undefined) laneCounts[skin.lane]++;
    heroCounts.set(skin.heroId, (heroCounts.get(skin.heroId) ?? 0) + 1);
    if (isHokCoupleSkin(skin)) couple++;
    if (isHokZodiacYearSkin(skin)) zodiac++;
    if (isHokEsportsSkin(skin)) esports++;
    if (isHokCollabSkin(skin)) collab++;
  }

  let heroMax = 0;
  let heroFull = 0;
  for (const [heroId, count] of heroCounts) {
    if (count > heroMax) heroMax = count;
    const heroTotal = skinsByHero.get(heroId)?.length ?? 0;
    if (heroTotal > 0 && count >= heroTotal) heroFull++;
  }
  const laneMin = Math.min(...HOK_LANES.map((l) => laneCounts[l] ?? 0));

  return { total, laneMin, heroMax, heroFull, ur, couple, zodiac, esports, collab };
}
