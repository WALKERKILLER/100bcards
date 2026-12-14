export type RarityKey = 'N' | 'R' | 'SR' | 'SSR' | 'UR';

export type ShelfCategory = 'normal' | 'blue' | 'purple' | 'gold';

export interface MarketState {
  slot: string;
  offers: string[];
  claimed: number[];
  goldClaimLevel: number;
  groupClaimLevel: number;
  memeClaimLevel?: number;
  hokClaimLevel?: number;
  baseAt: number;
  goldClaims?: number;
}

export interface GroupAvatar {
  mode: 'qq' | 'custom';
  qq?: string;
  pxGrid?: (string | null)[] | null;
  qqUrl?: string;
  female?: boolean;
  skin?: string;
  head?: string;
  hair?: string;
  body?: string;
  cloth?: string;
  hat?: string;
  glasses?: boolean;
  item?: string;
  scene?: string;
  sky?: number;
}

export interface GroupMemberRecord {
  uid: number;
  name: string;
  role?: string;
  wish?: string;
  birthday?: string;
  mbti?: string;
  answers: number[];
  avatar: GroupAvatar;
  createdAt: number;
  deterministic?: { luck: number; flavor: number[]; talent: number };
}

export interface GroupAbility {
  name: string;
  subtitle: string;
  description: string;
  examples: string;
}

export interface GroupQuestionOption {
  v: number;
  t: string;
}

export interface GroupQuestion {
  id: number;
  part: 1 | 2 | 3;
  dim?: number;
  pair?: [number, number];
  kind?: 'cal' | 'talent';
  text: string;
  opts: GroupQuestionOption[];
}

export interface SearchField {
  kind: string;
  weight: number;
  display: string;
  label: string;
  norm: string;
  compact: string;
  parts: string[];
  allowEdit: boolean;
  isLong: boolean;
  exactOnly: boolean;
}

export interface SearchEntry {
  key: string;
  sig: string;
  tier: number;
  score: number;
  fields: SearchField[];
  blob: string;
}

export interface SearchMatchResult {
  score: number;
  extra: SearchField | null;
}

export interface AppShellSnapshot {
  screen: string;
  groupCount: number;
  adminUnlocked: boolean;
  totalDraws: number;
  level: number;
}
