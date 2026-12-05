export type ZodiacElement = 'fire' | 'earth' | 'air' | 'water';

export interface ZodiacSign {
  id: string;
  name: string;
  shortName: string;
  enName: string;
  element: ZodiacElement;
  range: string;
  /** Inclusive start [month, day] and end [month, day]. */
  start: readonly [number, number];
  end: readonly [number, number];
  /** Clean 20x20 stroke-based SVG markup (inner elements). */
  svgPaths: string;
}

export const ZODIAC_SIGNS: readonly ZodiacSign[] = [
  {
    id: 'aries',
    name: '白羊座',
    shortName: '白羊',
    enName: 'Aries',
    element: 'fire',
    range: '3.21–4.19',
    start: [3, 21],
    end: [4, 19],
    svgPaths: '<path d="M10 17V8.2c0-2.8-2-4.7-4.3-4.7a3.2 3.2 0 0 0-3 3.2c0 1.4.8 2.4 1.9 2.7M10 8.2c0-2.8 2-4.7 4.3-4.7a3.2 3.2 0 0 1 3 3.2c0 1.4-.8 2.4-1.9 2.7"/>',
  },
  {
    id: 'taurus',
    name: '金牛座',
    shortName: '金牛',
    enName: 'Taurus',
    element: 'earth',
    range: '4.20–5.20',
    start: [4, 20],
    end: [5, 20],
    svgPaths: '<path d="M4.5 3.6c.4 3 2.5 5 5.5 5s5.1-2 5.5-5"/><circle cx="10" cy="13.2" r="4.3"/>',
  },
  {
    id: 'gemini',
    name: '双子座',
    shortName: '双子',
    enName: 'Gemini',
    element: 'air',
    range: '5.21–6.21',
    start: [5, 21],
    end: [6, 21],
    svgPaths: '<path d="M4 4.2c3.8 1.5 8.2 1.5 12 0M4 15.8c3.8-1.5 8.2-1.5 12 0M7.5 5.2v9.6M12.5 5.2v9.6"/>',
  },
  {
    id: 'cancer',
    name: '巨蟹座',
    shortName: '巨蟹',
    enName: 'Cancer',
    element: 'water',
    range: '6.22–7.22',
    start: [6, 22],
    end: [7, 22],
    svgPaths: '<circle cx="6.2" cy="7.2" r="2.4"/><path d="M6.2 4.8c4.6-.5 8.4 1 10.6 3.5"/><circle cx="13.8" cy="12.8" r="2.4"/><path d="M13.8 15.2c-4.6.5-8.4-1-10.6-3.5"/>',
  },
  {
    id: 'leo',
    name: '狮子座',
    shortName: '狮子',
    enName: 'Leo',
    element: 'fire',
    range: '7.23–8.22',
    start: [7, 23],
    end: [8, 22],
    svgPaths: '<circle cx="6.4" cy="12.8" r="2.6"/><path d="M8.6 11.4c-.6-3.5.7-7.4 3.8-7.4 2.4 0 3.7 1.9 3 4.5-.6 2.2-1.8 4.4-1.6 6.2.2 1.4 1.3 2 2.5 1.7.9-.2 1.4-.9 1.5-1.7"/>',
  },
  {
    id: 'virgo',
    name: '处女座',
    shortName: '处女',
    enName: 'Virgo',
    element: 'earth',
    range: '8.23–9.22',
    start: [8, 23],
    end: [9, 22],
    svgPaths: '<path d="M3.2 4.5c1 0 1.4.8 1.4 2v8.2M4.6 7.5c0-2 1.2-3 2.3-3s2.1 1 2.1 2.9v7.3M9 7.5c0-2 1.2-3 2.3-3s2.1 1 2.1 2.9v5.4c0 2.1 1.1 3.7 3 4.4M13.4 9.5c1.2-1.6 3.2-1.4 3.3.5.1 2.2-1.6 4.7-4.8 6.4"/>',
  },
  {
    id: 'libra',
    name: '天秤座',
    shortName: '天秤',
    enName: 'Libra',
    element: 'air',
    range: '9.23–10.23',
    start: [9, 23],
    end: [10, 23],
    svgPaths: '<path d="M3 15.8h14M3 12.2h3.6a3.7 3.7 0 1 1 6.8 0H17"/>',
  },
  {
    id: 'scorpio',
    name: '天蝎座',
    shortName: '天蝎',
    enName: 'Scorpio',
    element: 'water',
    range: '10.24–11.22',
    start: [10, 24],
    end: [11, 22],
    svgPaths: '<path d="M3 4.6c1 0 1.5.8 1.5 2v7.8M4.5 7.4c0-1.9 1.2-2.9 2.3-2.9s2.1 1 2.1 2.9v7M8.9 7.4c0-1.9 1.2-2.9 2.3-2.9s2.1 1 2.1 2.9v5.8c0 1.6 1 2.5 2.2 2.5 1 0 1.8-.8 2.2-1.9M15.4 12.6l2.3 1.2-.5 2.4"/>',
  },
  {
    id: 'sagittarius',
    name: '射手座',
    shortName: '射手',
    enName: 'Sagittarius',
    element: 'fire',
    range: '11.23–12.21',
    start: [11, 23],
    end: [12, 21],
    svgPaths: '<path d="M4.2 15.8 15.8 4.2M9.6 4.2h6.2v6.2M6.2 9.4l4.4 4.4"/>',
  },
  {
    id: 'capricorn',
    name: '摩羯座',
    shortName: '摩羯',
    enName: 'Capricorn',
    element: 'earth',
    range: '12.22–1.19',
    start: [12, 22],
    end: [1, 19],
    svgPaths: '<path d="M3.2 5.4c1.1 0 1.6.7 2 1.8l2.5 7.4 2.5-7.4c.5-1.5 1.8-2.2 3-1.4 1.2.8 1.5 2.6.9 4.5-.6 2-1.8 4.3-.4 5.7 1.1 1.1 3 .7 3.5-.8.5-1.4-.4-3-2-3.1-1.6-.1-2.8 1.2-3.2 2.8-.4 1.3-1.4 2.3-2.8 2.5"/>',
  },
  {
    id: 'aquarius',
    name: '水瓶座',
    shortName: '水瓶',
    enName: 'Aquarius',
    element: 'air',
    range: '1.20–2.18',
    start: [1, 20],
    end: [2, 18],
    svgPaths: '<path d="M2.6 8.2 5.4 5.6l2.8 2.6 2.8-2.6 2.8 2.6 3.6-2.6M2.6 13.8l2.8-2.6 2.8 2.6 2.8-2.6 2.8 2.6 3.6-2.6"/>',
  },
  {
    id: 'pisces',
    name: '双鱼座',
    shortName: '双鱼',
    enName: 'Pisces',
    element: 'water',
    range: '2.19–3.20',
    start: [2, 19],
    end: [3, 20],
    svgPaths: '<path d="M5 3.6c2.6 3.6 2.6 9.2 0 12.8M15 3.6c-2.6 3.6-2.6 9.2 0 12.8M3.4 10h13.2"/>',
  },
];

const DAYS_IN_MONTH = [0, 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const ZODIAC_BY_ALIAS = new Map<string, ZodiacSign>();
for (const sign of ZODIAC_SIGNS) {
  ZODIAC_BY_ALIAS.set(sign.name, sign);
  ZODIAC_BY_ALIAS.set(sign.shortName, sign);
  ZODIAC_BY_ALIAS.set(sign.id, sign);
  ZODIAC_BY_ALIAS.set(sign.enName.toLowerCase(), sign);
}
// Common Chinese variant spellings
const EXTRA_ALIASES: Record<string, string> = {
  '牧羊座': 'aries', '牧羊': 'aries',
  '魔羯座': 'capricorn', '魔羯': 'capricorn', '山羊座': 'capricorn', '山羊': 'capricorn',
  '天平座': 'libra', '天平': 'libra',
  '宝瓶座': 'aquarius', '宝瓶': 'aquarius',
  '人马座': 'sagittarius', '人马': 'sagittarius',
  '室女座': 'virgo', '室女': 'virgo',
};
for (const [alias, id] of Object.entries(EXTRA_ALIASES)) {
  const found = ZODIAC_BY_ALIAS.get(id);
  if (found) ZODIAC_BY_ALIAS.set(alias, found);
}

export function zodiacFromMonthDay(month: number, day: number): ZodiacSign | null {
  if (!Number.isInteger(month) || !Number.isInteger(day) || month < 1 || month > 12) return null;
  if (day < 1 || day > DAYS_IN_MONTH[month]) return null;
  const md = month * 100 + day;
  for (const sign of ZODIAC_SIGNS) {
    const startMd = sign.start[0] * 100 + sign.start[1];
    const endMd = sign.end[0] * 100 + sign.end[1];
    if (startMd <= endMd) {
      if (md >= startMd && md <= endMd) return sign;
    } else if (md >= startMd || md <= endMd) {
      return sign;
    }
  }
  return null;
}

/**
 * Parses either a birthday string (e.g. "05月20日", "1999-05-18", "5.20", "0520")
 * or a zodiac name ("金牛座", "金牛", "Taurus") into a canonical ZodiacSign.
 */
export function resolveZodiac(raw: string | null | undefined): ZodiacSign | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const direct = ZODIAC_BY_ALIAS.get(trimmed) ?? ZODIAC_BY_ALIAS.get(trimmed.toLowerCase());
  if (direct) return direct;

  // Check if any known Chinese zodiac name is embedded (e.g. "金牛座 (05.20)")
  for (const sign of ZODIAC_SIGNS) {
    if (trimmed.includes(sign.name)) return sign;
  }

  // 1) Chinese date: (YYYY年)? M月 D(日|号)?
  const zhMatch = trimmed.match(/(?:^|\D)(?:(?:19|20)\d{2}\s*年\s*)?(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]?(?:\D|$)/);
  if (zhMatch) {
    return zodiacFromMonthDay(Number(zhMatch[1]), Number(zhMatch[2]));
  }

  // 2) ISO / numeric with year: YYYY[-/.]M[-/.]D
  const fullMatch = trimmed.match(/(?:^|\D)(?:19|20)\d{2}\s*[-/._\s]\s*(\d{1,2})\s*[-/._\s]\s*(\d{1,2})(?:\D|$)/);
  if (fullMatch) {
    return zodiacFromMonthDay(Number(fullMatch[1]), Number(fullMatch[2]));
  }

  // 3) Month-Day separated: M[-/.]D
  const mdMatch = trimmed.match(/^(\d{1,2})\s*[-/._]\s*(\d{1,2})$/);
  if (mdMatch) {
    return zodiacFromMonthDay(Number(mdMatch[1]), Number(mdMatch[2]));
  }

  // 4) Compact 8-digit YYYYMMDD
  const ymdCompact = trimmed.match(/^(?:19|20)\d{2}(\d{2})(\d{2})$/);
  if (ymdCompact) {
    return zodiacFromMonthDay(Number(ymdCompact[1]), Number(ymdCompact[2]));
  }

  // 5) Compact 4-digit MMDD (e.g. 0520, 1205)
  const mdCompact = trimmed.match(/^(\d{2})(\d{2})$/);
  if (mdCompact) {
    return zodiacFromMonthDay(Number(mdCompact[1]), Number(mdCompact[2]));
  }

  return null;
}

/**
 * Normalizes a birthday/zodiac input string into canonical zodiac name when parseable;
 * preserves non-date custom text untouched, or returns '' when empty.
 */
export function normalizeBirthdayToZodiac(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 20);
  if (!trimmed) return '';
  const sign = resolveZodiac(trimmed);
  return sign ? sign.name : trimmed;
}

export function zodiacSvgMarkup(sign: ZodiacSign, className = 'zodiac-svg'): string {
  return `<svg class="${className}" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${sign.svgPaths}</svg>`;
}
