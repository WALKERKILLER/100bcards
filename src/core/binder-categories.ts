/**
 * Binder two-level category taxonomy (一级分类 + 二级分类) & fast O(1) key classifiers.
 *
 * Primary categories:
 *   - all     : 全部
 *   - classic : 人物 (历史名人 / 芸芸众生)
 *   - group   : 群友 (MBTI 四大阵营 + 星座四象)
 *   - meme    : 网络梗 (抽象整活 / 主播博主 / 名师大佬 / 影视乐坛)
 *   - hok     : 王者 (五条分路 + 典藏无双/情侣/年限/赛事/联动)
 */

import { isXmasId } from './christmas-pack';
import { isGroupId } from '../data/group-questions';
import {
  getHokSkinByPersonId,
  isHokCollabSkin,
  isHokCoupleSkin,
  isHokEsportsSkin,
  isHokId,
  isHokZodiacYearSkin,
} from './hok-pack';
import { resolveZodiac, type ZodiacElement } from './zodiac';

export type BinderCategoryId = 'all' | 'classic' | 'group' | 'meme' | 'hok' | 'xmas';

export interface BinderCategoryDef {
  id: BinderCategoryId;
  label: string;
  enLabel: string;
  accent: 'default' | 'classic' | 'group' | 'meme' | 'hok' | 'xmas';
  /** Only show this pill when the player owns >=1 card in this category (keeps default rail clean). */
  hideWhenEmpty?: boolean;
}

export interface BinderSubCategoryDef {
  id: string;
  label: string;
  enLabel: string;
  /** Optional visual divider before this chip (e.g. lane vs theme, MBTI vs zodiac). */
  dividerBefore?: boolean;
}

export interface BinderGroupMeta {
  mbti?: string;
  birthday?: string;
  zodiacElement?: ZodiacElement | null;
}

export interface BinderCategoryContext {
  memeIds: ReadonlySet<number>;
  famousIds: ReadonlySet<number>;
  getMemeCode?: (id: number) => string | undefined;
  getGroupMeta?: (id: number) => BinderGroupMeta | null | undefined;
}

export const BINDER_CATEGORIES: readonly BinderCategoryDef[] = [
  { id: 'all', label: '全部', enLabel: 'All', accent: 'default' },
  { id: 'classic', label: '人物', enLabel: 'Humans', accent: 'classic' },
  { id: 'group', label: '群友', enLabel: 'Friends', accent: 'group' },
  { id: 'meme', label: '网络梗', enLabel: 'Memes', accent: 'meme' },
  { id: 'hok', label: '王者', enLabel: 'HoK', accent: 'hok' },
  { id: 'xmas', label: '圣诞', enLabel: 'Xmas', accent: 'xmas', hideWhenEmpty: true },
];

export const BINDER_SUB_CATEGORIES: Readonly<Record<Exclude<BinderCategoryId, 'all'>, readonly BinderSubCategoryDef[]>> = {
  classic: [
    { id: 'all', label: '全部', enLabel: 'All' },
    { id: 'famous', label: '历史名人', enLabel: 'Historical' },
    { id: 'ordinary', label: '芸芸众生', enLabel: 'Ordinary' },
  ],
  group: [
    { id: 'all', label: '全部', enLabel: 'All' },
    { id: 'nt', label: '分析家 NT', enLabel: 'NT' },
    { id: 'nf', label: '外交家 NF', enLabel: 'NF' },
    { id: 'sj', label: '守护者 SJ', enLabel: 'SJ' },
    { id: 'sp', label: '探险家 SP', enLabel: 'SP' },
    { id: 'fire', label: '火象', enLabel: 'Fire', dividerBefore: true },
    { id: 'earth', label: '土象', enLabel: 'Earth' },
    { id: 'air', label: '风象', enLabel: 'Air' },
    { id: 'water', label: '水象', enLabel: 'Water' },
  ],
  meme: [
    { id: 'all', label: '全部', enLabel: 'All' },
    { id: 'abstract', label: '抽象整活', enLabel: 'Absurd' },
    { id: 'creator', label: '主播博主', enLabel: 'Creators' },
    { id: 'mentor', label: '名师大佬', enLabel: 'Mentors' },
    { id: 'pop', label: '影视乐坛', enLabel: 'Pop & Classics' },
  ],
  hok: [
    { id: 'all', label: '全部', enLabel: 'All' },
    { id: 'mid', label: '中路', enLabel: 'Mid' },
    { id: 'jungle', label: '打野', enLabel: 'Jungle' },
    { id: 'top', label: '对抗路', enLabel: 'Clash' },
    { id: 'bot', label: '发育路', enLabel: 'Farm' },
    { id: 'support', label: '游走', enLabel: 'Roam' },
    { id: 'prestige', label: '典藏/无双', enLabel: 'Prestige UR', dividerBefore: true },
    { id: 'couple', label: '情侣', enLabel: 'Couple' },
    { id: 'zodiac', label: '年限', enLabel: 'Zodiac' },
    { id: 'esports', label: '赛事', enLabel: 'Esports' },
    { id: 'collab', label: '联动', enLabel: 'Collab' },
  ],
  xmas: [
    { id: 'all', label: '圣诞夜五人行', enLabel: 'Christmas Set' },
  ],
};

// Complete deterministic partition of all 50 curated Chinese internet meme codes (MEME01..MEME50)
export type MemeSubCategoryId = 'abstract' | 'creator' | 'mentor' | 'pop';

const MEME_SUB_BY_INDEX: readonly MemeSubCategoryId[] = [
  'abstract', // MEME01 蔡徐坤
  'abstract', // MEME02 马保国
  'abstract', // MEME03 孙笑川
  'mentor',   // MEME04 雷军
  'mentor',   // MEME05 罗永浩
  'pop',      // MEME06 吴京
  'pop',      // MEME07 丁真
  'abstract', // MEME08 老八
  'pop',      // MEME09 成龙
  'abstract', // MEME10 冬泳怪鸽
  'abstract', // MEME11 虎哥
  'abstract', // MEME12 神鹰哥
  'abstract', // MEME13 大胃袋良子
  'abstract', // MEME14 药水哥
  'abstract', // MEME15 庞麦郎
  'creator',  // MEME16 手工耿
  'creator',  // MEME17 华农兄弟
  'creator',  // MEME18 李子柒
  'creator',  // MEME19 李佳琦
  'creator',  // MEME20 董宇辉
  'creator',  // MEME21 疯狂小杨哥
  'mentor',   // MEME22 张雪峰
  'mentor',   // MEME23 罗翔
  'mentor',   // MEME24 傅园慧
  'creator',  // MEME25 papi酱
  'pop',      // MEME26 大衣哥
  'pop',      // MEME27 周杰伦
  'mentor',   // MEME28 王冰冰
  'creator',  // MEME29 张同学
  'mentor',   // MEME30 韦东奕
  'abstract', // MEME31 蓝瘦香菇
  'abstract', // MEME32 乔碧萝
  'creator',  // MEME33 陈一发儿
  'creator',  // MEME34 大司马
  'creator',  // MEME35 旭旭宝宝
  'pop',      // MEME36 谢孟伟
  'pop',      // MEME37 潘长江
  'creator',  // MEME38 王自如
  'pop',      // MEME39 凤姐
  'pop',      // MEME40 芙蓉姐姐
  'pop',      // MEME41 犀利哥
  'abstract', // MEME42 贾君鹏
  'abstract', // MEME43 黄鹤
  'abstract', // MEME44 面筋哥
  'mentor',   // MEME45 王思聪
  'pop',      // MEME46 大张伟
  'mentor',   // MEME47 撒贝宁
  'pop',      // MEME48 张学友
  'creator',  // MEME49 薇娅
  'mentor',   // MEME50 康辉
];

const MEME_SUB_BY_CODE: ReadonlyMap<string, MemeSubCategoryId> = new Map(
  MEME_SUB_BY_INDEX.map((sub, i) => [`MEME${String(i + 1).padStart(2, '0')}`, sub]),
);

export function parseBinderKeyId(key: string): number {
  const colon = key.indexOf(':');
  return Number(colon > 0 ? key.slice(0, colon) : key);
}

export function classifyBinderPrimaryId(
  id: number,
  memeIds: ReadonlySet<number>,
): Exclude<BinderCategoryId, 'all'> {
  if (isXmasId(id)) return 'xmas';
  if (isGroupId(id)) return 'group';
  if (isHokId(id)) return 'hok';
  if (memeIds.has(id)) return 'meme';
  return 'classic';
}

export function classifyBinderPrimaryKey(
  key: string,
  memeIds: ReadonlySet<number>,
): Exclude<BinderCategoryId, 'all'> {
  return classifyBinderPrimaryId(parseBinderKeyId(key), memeIds);
}

export function memeSubCategoryOf(id: number, memeCode?: string): MemeSubCategoryId {
  if (memeCode) {
    const byCode = MEME_SUB_BY_CODE.get(memeCode);
    if (byCode) return byCode;
  }
  const rawIdx = id - 97700000001;
  if (rawIdx >= 0 && rawIdx < MEME_SUB_BY_INDEX.length) {
    return MEME_SUB_BY_INDEX[rawIdx];
  }
  return 'abstract';
}

export function mbtiTemperamentOf(mbti: string | undefined): 'nt' | 'nf' | 'sj' | 'sp' | null {
  if (!mbti || mbti.length < 4) return null;
  const code = mbti.trim().toUpperCase();
  const c2 = code[1];
  const c3 = code[2];
  const c4 = code[3];
  if (c2 === 'N' && c3 === 'T') return 'nt';
  if (c2 === 'N' && c3 === 'F') return 'nf';
  if (c2 === 'S' && c4 === 'J') return 'sj';
  if (c2 === 'S' && c4 === 'P') return 'sp';
  return null;
}

const HOK_LANE_BY_SUB: Readonly<Record<string, string>> = {
  mid: '中路',
  jungle: '打野',
  top: '对抗路',
  bot: '发育路',
  support: '游走',
};

export function matchBinderCategory(
  key: string,
  category: BinderCategoryId,
  subCategory: string,
  ctx: BinderCategoryContext,
): boolean {
  if (category === 'all') return true;
  const id = parseBinderKeyId(key);
  const primary = classifyBinderPrimaryId(id, ctx.memeIds);
  if (primary !== category) return false;
  if (!subCategory || subCategory === 'all') return true;

  if (category === 'classic') {
    const isFamous = ctx.famousIds.has(id);
    if (subCategory === 'famous') return isFamous;
    if (subCategory === 'ordinary') return !isFamous;
    return true;
  }

  if (category === 'meme') {
    return memeSubCategoryOf(id, ctx.getMemeCode?.(id)) === subCategory;
  }

  if (category === 'group') {
    const meta = ctx.getGroupMeta?.(id);
    if (!meta) return false;
    if (subCategory === 'nt' || subCategory === 'nf' || subCategory === 'sj' || subCategory === 'sp') {
      return mbtiTemperamentOf(meta.mbti) === subCategory;
    }
    if (subCategory === 'fire' || subCategory === 'earth' || subCategory === 'air' || subCategory === 'water') {
      const el = meta.zodiacElement ?? resolveZodiac(meta.birthday)?.element ?? null;
      return el === subCategory;
    }
    return true;
  }

  if (category === 'hok') {
    const skin = getHokSkinByPersonId(id);
    if (!skin) return false;
    const lane = HOK_LANE_BY_SUB[subCategory];
    if (lane) return skin.lane === lane;
    if (subCategory === 'prestige') return skin.tier === 4;
    if (subCategory === 'couple') return isHokCoupleSkin(skin);
    if (subCategory === 'zodiac') return isHokZodiacYearSkin(skin);
    if (subCategory === 'esports') return isHokEsportsSkin(skin);
    if (subCategory === 'collab') return isHokCollabSkin(skin);
    return true;
  }

  return true;
}

export function countBinderCategories(
  keys: readonly string[],
  ctx: BinderCategoryContext,
): Record<BinderCategoryId, number> {
  const counts: Record<BinderCategoryId, number> = {
    all: keys.length,
    classic: 0,
    group: 0,
    meme: 0,
    hok: 0,
    xmas: 0,
  };
  for (let i = 0; i < keys.length; i++) {
    const primary = classifyBinderPrimaryKey(keys[i], ctx.memeIds);
    counts[primary]++;
  }
  return counts;
}

export function countBinderSubCategories(
  categoryKeys: readonly string[],
  category: Exclude<BinderCategoryId, 'all'>,
  ctx: BinderCategoryContext,
): Record<string, number> {
  const defs = BINDER_SUB_CATEGORIES[category];
  const counts: Record<string, number> = { all: categoryKeys.length };
  for (const d of defs) {
    if (d.id !== 'all') counts[d.id] = 0;
  }
  for (let i = 0; i < categoryKeys.length; i++) {
    const key = categoryKeys[i];
    const id = parseBinderKeyId(key);
    if (category === 'classic') {
      if (ctx.famousIds.has(id)) counts.famous++;
      else counts.ordinary++;
    } else if (category === 'meme') {
      const sub = memeSubCategoryOf(id, ctx.getMemeCode?.(id));
      counts[sub] = (counts[sub] ?? 0) + 1;
    } else if (category === 'group') {
      const meta = ctx.getGroupMeta?.(id);
      if (!meta) continue;
      const temp = mbtiTemperamentOf(meta.mbti);
      if (temp) counts[temp]++;
      const el = meta.zodiacElement ?? resolveZodiac(meta.birthday)?.element ?? null;
      if (el) counts[el]++;
    } else if (category === 'hok') {
      const skin = getHokSkinByPersonId(id);
      if (!skin) continue;
      if (skin.lane === '中路') counts.mid++;
      else if (skin.lane === '打野') counts.jungle++;
      else if (skin.lane === '对抗路') counts.top++;
      else if (skin.lane === '发育路') counts.bot++;
      else if (skin.lane === '游走') counts.support++;
      if (skin.tier === 4) counts.prestige++;
      if (isHokCoupleSkin(skin)) counts.couple++;
      if (isHokZodiacYearSkin(skin)) counts.zodiac++;
      if (isHokEsportsSkin(skin)) counts.esports++;
      if (isHokCollabSkin(skin)) counts.collab++;
    }
  }
  return counts;
}

export function binderSearchPlaceholder(category: BinderCategoryId, isEn = false): string {
  if (isEn) {
    if (category === 'group') return 'Search friends by name, MBTI, zodiac, or wish…';
    if (category === 'meme') return 'Search meme legends, roles, or codes…';
    if (category === 'hok') return 'Search hero, skin name, lane, tag, or HOK code…';
    if (category === 'classic') return 'Search name, job, region, talent, era, or ID…';
    return 'Search name, hero, friend, meme, talent, or ID…';
  }
  if (category === 'group') return '检索群友昵称、MBTI、星座、身份或愿望…';
  if (category === 'meme') return '检索网络梗人物、职业、经典台词或编号…';
  if (category === 'hok') return '检索王者英雄、皮肤名、分路、标签或 HOK 编号…';
  if (category === 'classic') return '检索姓名、职业、地区、天赋、年代或编号…';
  return '检索姓名、群友、网络梗、王者皮肤、天赋或编号…';
}
