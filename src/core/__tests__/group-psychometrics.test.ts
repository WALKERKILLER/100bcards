import { describe, expect, it } from 'vitest';
import { GROUP_ID_BASE, GROUP_QUESTIONS } from '../../data/group-questions';
import {
  COHORT_PERCENTILE_CUTOFFS,
  RARITY_INDEX_WEIGHTS,
  SMALL_POOL_RI_THRESHOLDS,
  computeGroupCardsPure,
  hashNormal,
  normalTailProb,
} from '../group-psychometrics';
import type { GroupMemberRecord } from '../types';

const deps = {
  totalPopulation: 100_000_000_000,
  attributeNames: ['体质', '智力', '幸福', '名气', '相貌', '运气'],
  tierForRank: (rank: number) => (rank < 1e7 ? 4 : rank < 5e8 ? 3 : rank < 5e9 ? 2 : rank < 2.5e10 ? 1 : 0),
  tierX: [1, 0.25, 0.05, 0.005, 0.0001],
  abilityIndexByName: new Map([
    ['耐力', 1],
    ['抽象思维', 2],
    ['共情', 3],
    ['感染力', 4],
    ['色彩感', 5],
    ['好奇心', 6],
  ]),
};

function makeMember(uid: number, name: string, ans: number[]): GroupMemberRecord {
  return {
    uid,
    name,
    role: '群友',
    wish: '天天出金',
    birthday: '05月18日',
    mbti: 'ENFP',
    answers: ans,
    avatar: { mode: 'custom', qq: '999999', scene: 'modern', sky: 0 },
    createdAt: 1700000000000 + uid,
  };
}

describe('group-psychometrics', () => {
  it('never leaks hidden dimension/score labels in visible GROUP_QUESTIONS text', () => {
    expect(GROUP_QUESTIONS).toHaveLength(20);
    const allVisible = GROUP_QUESTIONS.flatMap((q) => [q.text, ...q.opts.map((o) => o.t)]).join('\n');
    expect(allVisible).not.toMatch(/【(?:体质|智力|相貌|运气|幸福|名气|防刷分|测谎|L量表|维度)[^】]*】/);
    expect(allVisible).not.toMatch(/[（(]\s*\d+\s*分\s*[）)]/);
    expect(allVisible).not.toMatch(/\+1\.5|-0\.5|测谎|L量表/);
  });

  it('produces deterministic luck hash and valid normal tail probability', () => {
    expect(hashNormal('alice')).toBe(hashNormal('alice'));
    expect(normalTailProb(0)).toBeCloseTo(0.5, 4);
    expect(normalTailProb(3)).toBeLessThan(0.002);
  });

  it('applies Q19 L-scale compression when all-max answers pick option A', () => {
    const honestMax = makeMember(1, '诚实佬', [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 0, 0, 0, 0, 0, 0, 1, 0]);
    const perfectMax = makeMember(2, '完美佬', [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 0, 0, 0, 0, 0, 0, 0, 0]);
    const cards = computeGroupCardsPure([honestMax, perfectMax], deps);
    const cHonest = cards.get(GROUP_ID_BASE + 1)! as { attributes: Array<{ score: number }>; life: null };
    const cPerfect = cards.get(GROUP_ID_BASE + 2)! as { attributes: Array<{ score: number }>; life: null };
    const sumHonest = cHonest.attributes.reduce((a, b) => a + b.score, 0);
    const sumPerfect = cPerfect.attributes.reduce((a, b) => a + b.score, 0);
    expect(sumPerfect).toBeLessThan(sumHonest);
    expect(cHonest.life).toBeNull();
  });

  it('places balanced and specialist small-pool profiles primarily in R/SR with N and SSR/UR as minorities', () => {
    expect(RARITY_INDEX_WEIGHTS.mean + RARITY_INDEX_WEIGHTS.top2).toBeCloseTo(1, 6);
    expect(SMALL_POOL_RI_THRESHOLDS).toHaveLength(4);
    expect(COHORT_PERCENTILE_CUTOFFS).toHaveLength(4);

    const low = makeMember(10, '低分咸鱼', [1, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 0, 1, 0, 1, 0, 1, 1, 0]);
    const typical = makeMember(11, '普通群友', [2, 3, 3, 2, 2, 3, 3, 2, 2, 2, 2, 3, 0, 0, 1, 0, 1, 0, 1, 1]);
    const specialist = makeMember(12, '偏科技术宅', [1, 2, 4, 4, 2, 2, 4, 3, 1, 2, 2, 2, 1, 0, 0, 1, 0, 1, 2, 5]);
    const strong = makeMember(13, '高能大佬', [3, 4, 4, 4, 3, 4, 3, 4, 3, 3, 3, 4, 1, 0, 1, 0, 1, 0, 1, 4]);
    const cards = computeGroupCardsPure([low, typical, specialist, strong], deps);

    const tierOf = (uid: number) => (cards.get(GROUP_ID_BASE + uid) as { tier: number }).tier;
    const scoreOf = (uid: number) => (cards.get(GROUP_ID_BASE + uid) as { score: number }).score;

    expect(tierOf(10)).toBe(0); // N
    expect(tierOf(11)).toBeGreaterThanOrEqual(1); // R or SR, not trapped in N
    expect(tierOf(12)).toBeGreaterThanOrEqual(1); // Specialist reaches R/SR despite honest lows
    expect(tierOf(13)).toBeGreaterThanOrEqual(3); // Strong profile reaches SSR/UR
    expect(scoreOf(11)).toBeGreaterThanOrEqual(100);
    expect(scoreOf(13)).toBeGreaterThan(scoreOf(11));
  });

  it('distributes an N>=10 cohort smoothly with R/SR majority and N/SSR/UR minorities', () => {
    const members: GroupMemberRecord[] = Array.from({ length: 20 }, (_, i) => {
      const base = 1 + (i % 4);
      const bump = i >= 14 ? 4 : i >= 6 ? 3 : 2;
      const ans = [
        base, bump, bump, base, base, bump, base, bump,
        Math.min(4, base + (i % 2)), base, bump, base,
        i % 2, (i + 1) % 2, i % 2, (i + 1) % 2, i % 2, (i + 1) % 2,
        (i % 3) + 1, i % 6,
      ];
      return makeMember(100 + i, `群友_${i}`, ans);
    });
    const cards = computeGroupCardsPure(members, deps);
    const counts = [0, 0, 0, 0, 0];
    for (const card of cards.values()) {
      counts[(card as { tier: number }).tier] += 1;
    }
    // 20 members at [0.05, 0.16, 0.48, 0.82] => 1 UR, 2 SSR, 7 SR, 6 R, 4 N (R+SR = 13/20 = 65%)
    expect(counts[4]).toBe(1);
    expect(counts[3]).toBe(2);
    expect(counts[1] + counts[2]).toBeGreaterThanOrEqual(12);
    expect(counts[0]).toBeLessThanOrEqual(4);
  });
});
