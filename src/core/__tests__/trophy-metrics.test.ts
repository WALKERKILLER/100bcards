import { describe, expect, it } from 'vitest';
import {
  countReunions,
  evaluateCardTrophyFlags,
  NEW_TROPHY_IDS_V2,
  shouldSilentBackfillTrack,
} from '../trophy-metrics';

describe('trophy-metrics', () => {
  it('evaluates extreme contrast, luck, lifespan, talent, and cohort flags accurately', () => {
    const flags = evaluateCardTrophyFlags({
      id: 123456,
      birth: 2003,
      age: 972,
      life: 980,
      remaining: 8,
      wishId: 42,
      attrScores: [50, 96, 11, 40, 62, 95],
      tagCount: 5,
    });
    expect(flags.lopsided).toBe(true);
    expect(flags.blessed).toBe(true);
    expect(flags.jinxed).toBe(false);
    expect(flags.twilight).toBe(true);
    expect(flags.octogenarian).toBe(true);
    expect(flags.polymath).toBe(true);
    expect(flags.blank).toBe(false);
    expect(flags.millennial).toBe(true);
    expect(flags.birthYear).toBe(2003);
    expect(flags.wishId).toBe(42);
  });

  it('distinguishes blank ordinary cards, jinxed cards, historical famous, and meme cards', () => {
    const blankJinxed = evaluateCardTrophyFlags({
      id: 999,
      birth: 1920,
      age: 300,
      life: 840,
      attrScores: [30, 42, 20, 18, 45, 4],
      tagCount: 0,
    });
    expect(blankJinxed.blank).toBe(true);
    expect(blankJinxed.jinxed).toBe(true);
    expect(blankJinxed.lopsided).toBe(false);

    const memeCard = evaluateCardTrophyFlags({
      id: 11451419198,
      historical: { qid: 'Q1' },
      isMeme: true,
      birth: 1990,
      age: 288,
      life: 900,
      attrScores: [70, 70, 70, 70, 70, 70],
      tagCount: 2,
    });
    expect(memeCard.isMeme).toBe(true);
    expect(memeCard.isFamous).toBe(false);
  });

  it('extracts valid MBTI and zodiac sign for active group members while excluding withdrawn cards', () => {
    const active = evaluateCardTrophyFlags({
      id: 900000000002,
      isGroup: true,
      mbti: 'intp',
      birthday: '10-28',
      attrScores: [60, 88, 72, 66, 75, 81],
      tagCount: 4,
    });
    expect(active.isGroupMember).toBe(true);
    expect(active.mbti).toBe('INTP');
    expect(active.zodiacId).toBe('scorpio');
    expect(active.twilight).toBe(false);
    expect(active.octogenarian).toBe(false);
    expect(active.birthYear).toBeNull();

    const withdrawn = evaluateCardTrophyFlags({
      id: 900000000003,
      isGroup: true,
      withdrawn: true,
      mbti: 'ENTP',
      birthday: '03-25',
      attrScores: [50, 50, 50, 50, 50, 50],
      tagCount: 0,
    });
    expect(withdrawn.isGroupMember).toBe(false);
    expect(withdrawn.mbti).toBe('');
    expect(withdrawn.zodiacId).toBe('');
  });

  it('counts same-person multi-age reunions accurately in O(N)', () => {
    expect(countReunions(['100:120', '200:240', '100:600', '100:840', '300:12', '200:480'])).toBe(2);
    expect(countReunions(['100:120', '200:240', '300:360'])).toBe(0);
  });

  it('applies silent retroactive backfill only for existing saves on unseen v2 tracks', () => {
    expect(NEW_TROPHY_IDS_V2.size).toBe(17);
    expect(shouldSilentBackfillTrack(true, { open: 3 }, 'famous')).toBe(true);
    expect(shouldSilentBackfillTrack(true, { open: 3, famous: 0 }, 'famous')).toBe(false);
    expect(shouldSilentBackfillTrack(true, { open: 3 }, 'open')).toBe(false);
    expect(shouldSilentBackfillTrack(false, {}, 'famous')).toBe(false);
  });
});
