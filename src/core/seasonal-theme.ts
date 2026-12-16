/**
 * Seasonal easter-egg theme resolver (Christmas Day auto-activation + preview override).
 *
 * Automatically activates on December 25 (local browser time: month === 11, day === 25).
 * Supports URL query overrides for testing/preview:
 *   - ?xmas=1 or ?theme=christmas -> force enable
 *   - ?xmas=0 or ?theme=default   -> force disable
 */

export type SeasonalThemeId = 'none' | 'christmas';

export interface SeasonalThemeState {
  theme: SeasonalThemeId;
  active: boolean;
  source: 'date' | 'query' | 'none';
  year: number;
}

export function isChristmasDate(date: Date = new Date()): boolean {
  return date.getMonth() === 11 && date.getDate() === 25;
}

export function resolveSeasonalTheme(
  date: Date = new Date(),
  search = '',
): SeasonalThemeState {
  const year = date.getFullYear();
  if (search) {
    const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    const xmas = params.get('xmas');
    const theme = (params.get('theme') ?? '').trim().toLowerCase();
    if (xmas === '0' || xmas === 'false' || theme === 'none' || theme === 'default') {
      return { theme: 'none', active: false, source: 'query', year };
    }
    if (xmas === '1' || xmas === 'true' || theme === 'christmas' || theme === 'xmas') {
      return { theme: 'christmas', active: true, source: 'query', year };
    }
  }
  if (isChristmasDate(date)) {
    return { theme: 'christmas', active: true, source: 'date', year };
  }
  return { theme: 'none', active: false, source: 'none', year };
}

export interface ChristmasGreeting {
  stamp: string;
  headline: string;
  body: string;
  footnote: string;
}

export function buildChristmasGreeting(
  year: number,
  drawCount: number,
  isEn = false,
): ChristmasGreeting {
  if (isEn) {
    return {
      stamp: `DEC 25 · ${year}`,
      headline: 'Merry Christmas from the Archive',
      body: drawCount > 0
        ? `Out of 100 billion lives across human history, thank you for meeting us on Christmas Day. You have already opened ${drawCount.toLocaleString('en')} booster packs in this archive.`
        : 'Out of 100 billion lives across human history, thank you for stepping into the Winter Archive on Christmas Day. May your next booster pack glow with rare luck.',
      footnote: 'Seasonal Easter Egg · Automatically appears every December 25',
    };
  }
  return {
    stamp: `NO. 1225 · ${year}`,
    headline: '冬日邮局 · 圣诞快乐',
    body: drawCount > 0
      ? `在地球曾存在过的 1000 亿人里，很高兴在这个圣诞节与你相逢。你已经在这里开启了 ${drawCount.toLocaleString('zh-CN')} 包人生档案，愿今晚撕开的每一包都有好手气。`
      : '在地球曾存在过的 1000 亿人里，很高兴在这个圣诞节推开档案室的门。炉火已暖，愿你今晚撕开的第一包就闪耀出意想不到的稀有光芒。',
    footnote: '圣诞限定彩蛋 · 每年 12 月 25 日自动点亮',
  };
}
