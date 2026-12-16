import { describe, expect, it } from 'vitest';
import {
  buildChristmasGreeting,
  isChristmasDate,
  resolveSeasonalTheme,
} from '../seasonal-theme';

describe('seasonal-theme Christmas auto-activation', () => {
  it('activates automatically only on December 25 local date', () => {
    expect(isChristmasDate(new Date(2026, 11, 25, 0, 1, 0))).toBe(true);
    expect(isChristmasDate(new Date(2026, 11, 25, 23, 59, 0))).toBe(true);
    expect(isChristmasDate(new Date(2026, 11, 24, 23, 59, 0))).toBe(false);
    expect(isChristmasDate(new Date(2026, 11, 26, 0, 0, 0))).toBe(false);
    expect(isChristmasDate(new Date(2026, 10, 25, 12, 0, 0))).toBe(false);

    const onXmas = resolveSeasonalTheme(new Date(2026, 11, 25, 10, 0, 0), '');
    expect(onXmas).toEqual({ theme: 'christmas', active: true, source: 'date', year: 2026 });

    const normalDay = resolveSeasonalTheme(new Date(2026, 11, 16, 10, 0, 0), '');
    expect(normalDay).toEqual({ theme: 'none', active: false, source: 'none', year: 2026 });
  });

  it('supports explicit preview query overrides without mutating system date', () => {
    const dec16 = new Date(2026, 11, 16, 10, 0, 0);
    const dec25 = new Date(2026, 11, 25, 10, 0, 0);

    expect(resolveSeasonalTheme(dec16, '?xmas=1')).toMatchObject({
      theme: 'christmas',
      active: true,
      source: 'query',
    });
    expect(resolveSeasonalTheme(dec16, '?theme=christmas')).toMatchObject({
      theme: 'christmas',
      active: true,
      source: 'query',
    });
    expect(resolveSeasonalTheme(dec25, '?xmas=0')).toMatchObject({
      theme: 'none',
      active: false,
      source: 'query',
    });
  });

  it('formats personalized archival Christmas postcard greetings', () => {
    const zh = buildChristmasGreeting(2026, 128, false);
    expect(zh.stamp).toBe('NO. 1225 · 2026');
    expect(zh.body).toContain('128');

    const en = buildChristmasGreeting(2026, 0, true);
    expect(en.headline).toContain('Merry Christmas');
    expect(en.body).toContain('Winter Archive');
  });
});
