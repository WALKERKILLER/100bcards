import { resolveZodiac } from './zodiac';

/**
 * The 17 trophy tracks introduced in the v2 trophy expansion.
 * Existing saves backfill these silently on first migration so veteran accounts
 * light up earned cups immediately without toast storms or runaway EXP spikes.
 */
export const NEW_TROPHY_IDS_V2: ReadonlySet<string> = new Set([
  'famous',
  'meme',
  'meetup',
  'mbti',
  'zodiac',
  'mirror',
  'lopsided',
  'blessed',
  'jinxed',
  'twilight',
  'elderAge',
  'polymath',
  'blank',
  'wishes',
  'cohort',
  'y2k',
  'reunion',
]);

export interface TrophyCardInput {
  id: number;
  isGroup?: boolean;
  withdrawn?: boolean;
  historical?: unknown;
  isMeme?: boolean;
  birth?: number;
  age?: number;
  life?: number | null;
  remaining?: number | null;
  mbti?: string;
  birthday?: string;
  wishId?: number;
  attrScores: readonly number[];
  tagCount: number;
}

export interface CardTrophyFlags {
  isFamous: boolean;
  isMeme: boolean;
  isGroupMember: boolean;
  mbti: string;
  zodiacId: string;
  lopsided: boolean;
  blessed: boolean;
  jinxed: boolean;
  twilight: boolean;
  octogenarian: boolean;
  polymath: boolean;
  blank: boolean;
  millennial: boolean;
  birthYear: number | null;
  wishId: number;
}

export function evaluateCardTrophyFlags(card: TrophyCardInput): CardTrophyFlags {
  const scores = card.attrScores;
  let minScore = 100;
  let maxScore = 0;
  for (let i = 0; i < scores.length; i++) {
    const s = scores[i];
    if (s < minScore) minScore = s;
    if (s > maxScore) maxScore = s;
  }
  const luck = scores.length > 5 ? scores[5] : 50;
  const isGroup = Boolean(card.isGroup);
  const isGroupMember = isGroup && !card.withdrawn;
  const isMeme = !isGroup && Boolean(card.isMeme);
  const isFamous = !isGroup && !isMeme && Boolean(card.historical);
  const rawMbti = isGroupMember && typeof card.mbti === 'string' ? card.mbti.trim().toUpperCase() : '';
  const mbti = /^[EI][NS][TF][JP]$/.test(rawMbti) ? rawMbti : '';
  const zodiac = isGroupMember && card.birthday ? resolveZodiac(card.birthday) : null;
  const age = typeof card.age === 'number' ? card.age : 0;
  const life = typeof card.life === 'number' ? card.life : null;
  const remaining =
    typeof card.remaining === 'number'
      ? card.remaining
      : life !== null
        ? Math.max(0, life - age)
        : null;
  const birthYear = !isGroup && typeof card.birth === 'number' && Number.isFinite(card.birth)
    ? Math.trunc(card.birth)
    : null;

  return {
    isFamous,
    isMeme,
    isGroupMember,
    mbti,
    zodiacId: zodiac ? zodiac.id : '',
    lopsided: scores.length >= 6 && maxScore >= 90 && minScore <= 15,
    blessed: scores.length > 5 && luck >= 95,
    jinxed: scores.length > 5 && luck <= 5,
    twilight: !isGroup && life !== null && remaining !== null && remaining >= 0 && remaining < 12,
    octogenarian: !isGroup && age >= 960,
    polymath: card.tagCount >= 5,
    blank: scores.length >= 6 && maxScore <= 45 && card.tagCount === 0,
    millennial: birthYear !== null && birthYear >= 2000,
    birthYear,
    wishId: !isGroup && typeof card.wishId === 'number' && card.wishId > 0 ? card.wishId : 0,
  };
}

/**
 * Counts how many distinct person IDs appear in `keys` at 2 or more different ages ("重逢").
 * Runs in O(N) string scanning with zero loadPerson() calls (< 0.5ms for 8,000 cards).
 */
export function countReunions(keys: readonly string[]): number {
  const seen = new Set<string>();
  const reunited = new Set<string>();
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const colon = key.indexOf(':');
    if (colon <= 0) continue;
    const id = key.slice(0, colon);
    if (seen.has(id)) {
      reunited.add(id);
    } else {
      seen.add(id);
    }
  }
  return reunited.size;
}

/**
 * Returns true when an existing player save (which already has prior `seen` trophy history)
 * encounters a newly added v2 track for the first time and should backfill silently.
 */
export function shouldSilentBackfillTrack(
  hasPriorHistory: boolean,
  seenMap: Record<string, number>,
  trackId: string,
): boolean {
  return hasPriorHistory && NEW_TROPHY_IDS_V2.has(trackId) && seenMap[trackId] === undefined;
}
