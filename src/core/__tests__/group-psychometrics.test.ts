import { describe, expect, it } from 'vitest';
import { GROUP_ID_BASE, GROUP_QUESTIONS } from '../../data/group-questions';
import { computeGroupCardsPure, hashNormal, normalTailProb } from '../group-psychometrics';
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
});
