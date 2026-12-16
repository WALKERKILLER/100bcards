/**
 * Christmas Limited Set ("圣诞夜五人行" — 5 archival holiday cards).
 *
 * Pure domain core: deterministic IDs (920_000_000_001..5), serials (XMAS·1225-01..05),
 * attribute/talent profiles, first-person wishes, and non-duplicate guaranteed draw helper.
 */

export const XMAS_ID_BASE = 920_000_000_000;
export const XMAS_PACK_GRANT_COUNT = 5;

export type XmasSceneId = 'hearth' | 'aurora' | 'theater' | 'window' | 'postbox';

export interface XmasCardSpec {
  id: number;
  index: number;
  serial: string;
  name: string;
  enName: string;
  tier: 1 | 2 | 3 | 4;
  score: number;
  female: boolean;
  place: string;
  enPlace: string;
  era: string;
  enEra: string;
  year: number;
  role: string;
  enRole: string;
  wish: string;
  enWish: string;
  scene: XmasSceneId;
  // Standard 6-axis order matching ATTRIBUTES: [强健, 聪慧, 喜乐, 闻名, 俊美, 幸运]
  stats: readonly [number, number, number, number, number, number];
  tags: ReadonlyArray<{ label: string; enLabel: string; tier: number }>;
}

export const XMAS_CARDS: readonly XmasCardSpec[] = [
  {
    id: XMAS_ID_BASE + 1,
    index: 1,
    serial: 'XMAS·1225-01',
    name: '圣尼古拉',
    enName: 'Saint Nicholas',
    tier: 4,
    score: 97,
    female: false,
    place: '北极邮局 · 小亚细亚',
    enPlace: 'North Pole Post · Myra',
    era: '冬夜送礼人',
    enEra: 'Winter Gift-Bearer',
    year: 270,
    role: '圣诞夜送礼人',
    enRole: 'Christmas Gift-Bearer',
    wish: '趁壁炉里的火还没熄，再把最后一双袜子悄悄塞满。',
    enWish: 'Before the hearth dies down, let me quietly fill the very last stocking.',
    scene: 'hearth',
    stats: [84, 88, 99, 98, 82, 99],
    tags: [
      { label: '圣诞奇迹', enLabel: 'Holiday Miracle', tier: 4 },
      { label: '冬夜行者', enLabel: 'Winter Voyager', tier: 3 },
      { label: '心愿倾听者', enLabel: 'Wish Listener', tier: 3 },
    ],
  },
  {
    id: XMAS_ID_BASE + 2,
    index: 2,
    serial: 'XMAS·1225-02',
    name: '红鼻子鲁道夫',
    enName: 'Rudolph',
    tier: 3,
    score: 91,
    female: false,
    place: '极光雪原',
    enPlace: 'Aurora Tundra',
    era: '雾夜领航员',
    enEra: 'Fog-Night Navigator',
    year: 1939,
    role: '雪橇领航驯鹿',
    enRole: 'Lead Sleigh Reindeer',
    wish: '今夜雾这么大，还好我的鼻子够亮。',
    enWish: 'The fog is thick tonight—good thing my nose shines bright enough to lead.',
    scene: 'aurora',
    stats: [92, 78, 94, 91, 80, 93],
    tags: [
      { label: '极光破雾', enLabel: 'Fog Breaker', tier: 3 },
      { label: '雪原疾驰', enLabel: 'Snow Sprint', tier: 3 },
      { label: '天生亮点', enLabel: 'Born Beacon', tier: 2 },
    ],
  },
  {
    id: XMAS_ID_BASE + 3,
    index: 3,
    serial: 'XMAS·1225-03',
    name: '胡桃夹子王子',
    enName: 'The Nutcracker',
    tier: 3,
    score: 89,
    female: false,
    place: '冬夜木偶剧场',
    enPlace: 'Midnight Toy Theater',
    era: '糖果王国卫士',
    enEra: 'Sugarplum Guardian',
    year: 1816,
    role: '午夜钟声守卫',
    enRole: 'Midnight Chime Guard',
    wish: '十二点钟声一响，就轮到我来守卫这场美梦了。',
    enWish: 'Once the midnight bell strikes twelve, it is my turn to guard this dream.',
    scene: 'theater',
    stats: [90, 84, 86, 88, 92, 85],
    tags: [
      { label: '午夜钟鸣', enLabel: 'Midnight Chime', tier: 3 },
      { label: '礼帽剑舞', enLabel: 'Toy Saber', tier: 2 },
      { label: '梦境守望', enLabel: 'Dream Watch', tier: 2 },
    ],
  },
  {
    id: XMAS_ID_BASE + 4,
    index: 4,
    serial: 'XMAS·1225-04',
    name: '卖火柴的小女孩',
    enName: 'Little Match Girl',
    tier: 2,
    score: 82,
    female: true,
    place: '圣诞树窗前',
    enPlace: 'By the Hearth Window',
    era: '温暖终章',
    enEra: 'Warm Ending',
    year: 1845,
    role: '冬夜留灯人',
    enRole: 'Keeper of Warmth',
    wish: '这一根火柴不用再熄灭了，屋里真的有烤鹅和炉火。',
    enWish: 'This match never has to go out—inside, the hearth and roast goose are real.',
    scene: 'window',
    stats: [58, 79, 96, 86, 84, 90],
    tags: [
      { label: '炉火不熄', enLabel: 'Endless Hearth', tier: 2 },
      { label: '温柔终章', enLabel: 'Gentle Finale', tier: 2 },
      { label: '微光成星', enLabel: 'Spark to Star', tier: 1 },
    ],
  },
  {
    id: XMAS_ID_BASE + 5,
    index: 5,
    serial: 'XMAS·1225-05',
    name: '雪夜邮差',
    enName: 'Snowy Night Postman',
    tier: 1,
    score: 74,
    female: false,
    place: '冬日邮局门廊',
    enPlace: 'Winter Post Porch',
    era: '圣诞守夜人',
    enEra: 'Night Watch Courier',
    year: 2026,
    role: '火漆信使',
    enRole: 'Wax-Seal Courier',
    wish: '赶在天亮前，把每一封写给陌生人的信都投进信箱。',
    enWish: 'Before sunrise, I will drop every last letter to a stranger into the postbox.',
    scene: 'postbox',
    stats: [76, 74, 82, 68, 72, 80],
    tags: [
      { label: '火漆投递', enLabel: 'Wax-Seal Post', tier: 1 },
      { label: '踏雪而来', enLabel: 'Snow Walker', tier: 1 },
      { label: '冬夜守灯', enLabel: 'Lantern Keeper', tier: 1 },
    ],
  },
];

export const XMAS_CARD_COUNT = XMAS_CARDS.length;

const XMAS_ATTR_NAMES = ['强健', '聪慧', '喜乐', '闻名', '俊美', '幸运'] as const;

const specById = new Map<number, XmasCardSpec>(XMAS_CARDS.map((c) => [c.id, c]));

export function isXmasId(id: number): boolean {
  return Number.isInteger(id) && specById.has(id);
}

export function xmasCardKey(card: Pick<XmasCardSpec, 'id'>): string {
  return `${card.id}:0`;
}

export interface XmasPersonCard {
  id: number;
  age: number;
  name: string;
  tier: 1 | 2 | 3 | 4;
  score: number;
  isXmas: true;
  xmasCard: XmasCardSpec;
  xmasSerial: string;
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
  attributes: Array<{ name: string; score: number; rank: number; tier: number }>;
  tags: Array<{ label: string; tier: number }>;
  x: number;
}

const personCache = new Map<number, XmasPersonCard>();

export function xmasSpecToPerson(spec: XmasCardSpec): XmasPersonCard {
  const cached = personCache.get(spec.id);
  if (cached) return cached;

  const attributes = XMAS_ATTR_NAMES.map((name, idx) => {
    const score = spec.stats[idx];
    const tier = score >= 95 ? 4 : score >= 86 ? 3 : score >= 76 ? 2 : score >= 66 ? 1 : 0;
    const rank = Math.max(1, Math.round((100 - score) * 1_000_000_000));
    return { name, score, rank, tier };
  });

  const person: XmasPersonCard = {
    id: spec.id,
    age: 0,
    name: spec.name,
    tier: spec.tier,
    score: spec.score,
    isXmas: true,
    xmasCard: spec,
    xmasSerial: spec.serial,
    female: spec.female,
    place: spec.place,
    nation: spec.place,
    era: spec.era,
    birth: spec.year,
    year: spec.year,
    life: null,
    remaining: null,
    role: spec.role,
    wish: spec.wish,
    wishId: 0,
    attributes,
    tags: spec.tags.map((t) => ({ label: t.label, tier: t.tier })),
    x: Infinity,
  };
  personCache.set(spec.id, person);
  return person;
}

export function getXmasPersonById(id: number): XmasPersonCard | null {
  const spec = specById.get(id);
  return spec ? xmasSpecToPerson(spec) : null;
}

/**
 * Draw one Christmas Limited card with guaranteed unowned priority:
 * opening 5 packs always completes all 5 cards in the set with zero duplicate frustration.
 */
export function drawXmasCard(
  ownedKeys: ReadonlySet<string>,
  rng: () => number = Math.random,
): XmasPersonCard {
  const unowned = XMAS_CARDS.filter((c) => !ownedKeys.has(xmasCardKey(c)));
  const pool = unowned.length > 0 ? unowned : XMAS_CARDS;
  const pick = pool[Math.floor(rng() * pool.length)] ?? pool[0];
  return xmasSpecToPerson(pick);
}

export function countOwnedXmasCards(keys: readonly string[]): number {
  const seen = new Set<number>();
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (!key || !key.startsWith('920')) continue;
    const colon = key.indexOf(':');
    const pid = Number(colon > 0 ? key.slice(0, colon) : key);
    if (specById.has(pid)) seen.add(pid);
  }
  return seen.size;
}
