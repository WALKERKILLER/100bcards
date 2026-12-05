import { describe, expect, it } from 'vitest';
import {
  ZODIAC_SIGNS,
  normalizeBirthdayToZodiac,
  resolveZodiac,
  zodiacFromMonthDay,
  zodiacSvgMarkup,
} from '../zodiac';

describe('zodiac birthday mapping', () => {
  it('defines all 12 signs with valid non-overlapping boundaries and SVG paths', () => {
    expect(ZODIAC_SIGNS).toHaveLength(12);
    for (const sign of ZODIAC_SIGNS) {
      expect(zodiacFromMonthDay(sign.start[0], sign.start[1])?.id).toBe(sign.id);
      expect(zodiacFromMonthDay(sign.end[0], sign.end[1])?.id).toBe(sign.id);
      expect(zodiacSvgMarkup(sign)).toContain('<svg');
    }
    // Leap day maps cleanly to Pisces
    expect(zodiacFromMonthDay(2, 29)?.name).toBe('双鱼座');
    expect(zodiacFromMonthDay(2, 30)).toBeNull();
    expect(zodiacFromMonthDay(13, 1)).toBeNull();
  });

  it('parses common Chinese, ISO, dot/slash, compact, and alias formats', () => {
    const cases: Array<[string, string]> = [
      ['05月20日', '金牛座'],
      ['5月21号', '双子座'],
      ['1999-05-18', '金牛座'],
      ['2001/12/25', '摩羯座'],
      ['2000.1.15', '摩羯座'],
      ['1.20', '水瓶座'],
      ['10-24', '天蝎座'],
      ['0321', '白羊座'],
      ['20030815', '狮子座'],
      ['1998年7月1日', '巨蟹座'],
      ['天秤', '天秤座'],
      ['魔羯座', '摩羯座'],
      ['Scorpio', '天蝎座'],
    ];
    for (const [input, expected] of cases) {
      expect(resolveZodiac(input)?.name, `input=${input}`).toBe(expected);
      expect(normalizeBirthdayToZodiac(input)).toBe(expected);
    }
  });

  it('preserves empty values and unparseable custom strings safely', () => {
    expect(normalizeBirthdayToZodiac('')).toBe('');
    expect(normalizeBirthdayToZodiac('   ')).toBe('');
    expect(resolveZodiac('保密')).toBeNull();
    expect(normalizeBirthdayToZodiac('保密')).toBe('保密');
  });
});
