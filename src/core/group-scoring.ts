import { BASE_ABILITIES } from '../data/abilities.js';
import type { GroupPsychometricDeps } from './group-psychometrics';

export const TOTAL_POPULATION = 100_000_000_000;
export const ATTRIBUTE_NAMES = ['体质', '智力', '幸福', '名气', '相貌', '运气'] as const;
export const RARITY_THRESHOLDS = [TOTAL_POPULATION, 1_000_000_000, 10_000_000, 100_000, 1_000];
export const SCORE_A = 3415230401.7532887;
export const SCORE_Q = 0.632747328071192;
export const TIER_X = [Infinity, SCORE_A, SCORE_A * SCORE_Q ** 2, SCORE_A * SCORE_Q ** 4, SCORE_A * SCORE_Q ** 6];
export const groupScoringDeps: GroupPsychometricDeps = {
  totalPopulation: TOTAL_POPULATION,
  attributeNames: ATTRIBUTE_NAMES,
  tierForRank: (rank) => RARITY_THRESHOLDS.reduce((tier, limit, i) => rank <= limit ? i : tier, -1),
  tierX: TIER_X,
  abilityIndexByName: new Map(BASE_ABILITIES.map(({ name }, i) => [name, i])),
};
