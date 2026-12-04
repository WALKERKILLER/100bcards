import type { SearchEntry, SearchField, SearchMatchResult } from './types';

export const SEARCH_SEP_RE = /[\s·・\-_'’.,、，。/()（）「」【】[\]:：]+/;
export const SEARCH_NOISE_CHAR = /^[\s·・\-_'’.,、，。/()（）「」【】[\]:：]$/;
export const SEARCH_RARITY_RE = /^(n|r|sr|ssr|ur)$/;

const EXTRA_T2S: Record<string, string> = {
  臺: '台', 裡: '里', 裏: '里', 麵: '面', 髮: '发', 乾: '干', 餘: '余', 穀: '谷',
  製: '制', 採: '采', 錶: '表', 徵: '征', 捨: '舍', 緻: '致', 曆: '历', 穫: '获',
  鬥: '斗', 複: '复', 遊: '游', 隻: '只', 範: '范', 夥: '伙', 塗: '涂', 沖: '冲',
  準: '准', 週: '周', 夠: '够', 為: '为', 著: '着',
};

export interface NormalizedText {
  norm: string;
  compact: string;
  normMap: number[];
  compactMap: number[];
}

export function buildT2SMap(
  s2t: Record<string, string> = {},
  s2tPhrases: Record<string, string> = {},
): Record<string, string> {
  const map: Record<string, string> = Object.create(null);
  for (const [s, t] of Object.entries(s2t)) {
    if (!map[t]) map[t] = s;
  }
  for (const [s, t] of Object.entries(s2tPhrases)) {
    if (s.length === t.length) {
      for (let i = 0; i < s.length; i++) {
        if (s[i] !== t[i] && !map[t[i]]) map[t[i]] = s[i];
      }
    }
  }
  Object.assign(map, EXTRA_T2S);
  return map;
}

export function normCharWithMap(ch: string, t2s: Record<string, string>): string {
  const s = ch.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  let out = '';
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c === 0x3000) c = 32;
    else if (c >= 0xff01 && c <= 0xff5e) c -= 0xfee0;
    const ch2 = String.fromCharCode(c).toLowerCase();
    out += t2s[ch2] ?? ch2;
  }
  return out;
}

export function normWithMap(str: unknown, t2s: Record<string, string>): NormalizedText {
  const raw = String(str ?? '');
  let norm = '';
  let compact = '';
  const normMap: number[] = [];
  const compactMap: number[] = [];
  for (let i = 0; i < raw.length; ) {
    const cp = raw.codePointAt(i) ?? 0;
    const step = cp > 0xffff ? 2 : 1;
    const piece = normCharWithMap(raw.slice(i, i + step), t2s);
    for (let j = 0; j < piece.length; j++) {
      const c = piece[j];
      norm += c;
      normMap.push(i);
      if (!SEARCH_NOISE_CHAR.test(c)) {
        compact += c;
        compactMap.push(i);
      }
    }
    i += step;
  }
  return { norm, compact, normMap, compactMap };
}

export function normQuery(q: string, t2s: Record<string, string>): string[] {
  return normWithMap(q, t2s)
    .norm.trim()
    .split(/\s+/)
    .map((tok) => {
      let c = '';
      for (const ch of tok) {
        if (!SEARCH_NOISE_CHAR.test(ch)) c += ch;
      }
      return c;
    })
    .filter(Boolean);
}

export function makeSearchField(
  kind: string,
  weight: number,
  text: string,
  displayText: string | null | undefined,
  label: string,
  allowEdit: boolean,
  isLong: boolean,
  t2s: Record<string, string>,
  exactOnly = false,
): SearchField | null {
  if (!text) return null;
  const nm = normWithMap(text, t2s);
  if (!nm.compact) return null;
  const parts = allowEdit ? nm.norm.split(SEARCH_SEP_RE).filter(Boolean) : [];
  return {
    kind,
    weight,
    display: displayText ?? text,
    label: label || '',
    norm: nm.norm,
    compact: nm.compact,
    parts,
    allowEdit: Boolean(allowEdit),
    isLong: Boolean(isLong),
    exactOnly: Boolean(exactOnly),
  };
}

export function boundedDamerau(a: string, b: string, maxDist: number): number {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (a === b) return 0;
  if (maxDist === 1 && la === 2 && lb === 2) return a[0] === b[1] && a[1] === b[0] ? 1 : 2;
  let prev2: Int16Array | null = null;
  let prev: Int16Array = new Int16Array(lb + 1);
  let curr: Int16Array = new Int16Array(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;
  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    let rowMin = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j++) {
      const cb = b.charCodeAt(j - 1);
      const cost = ca === cb ? 0 : 1;
      let val = prev[j] + 1;
      const ins = curr[j - 1] + 1;
      if (ins < val) val = ins;
      const sub = prev[j - 1] + cost;
      if (sub < val) val = sub;
      if (i > 1 && j > 1 && prev2 && ca === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === cb) {
        const trn = prev2[j - 2] + 1;
        if (trn < val) val = trn;
      }
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev2;
    prev2 = prev;
    prev = curr;
    curr = tmp || new Int16Array(lb + 1);
  }
  return prev[lb];
}

export function sharedCharsAtLeast(a: string, b: string, need: number): boolean {
  if (need <= 0) return true;
  let hit = 0;
  for (let i = 0; i < a.length; i++) {
    if (b.indexOf(a[i]) !== -1) {
      hit++;
      if (hit >= need) return true;
    }
  }
  return false;
}

export function fuzzySubseqScore(q: string, target: string, isLong: boolean): number {
  const ql = q.length;
  const tl = target.length;
  if (ql < 2 || tl < ql) return 0;
  let best = 0;
  let starts = 0;
  let from = 0;
  while (starts < 4) {
    const first = target.indexOf(q[0], from);
    if (first === -1 || tl - first < ql) break;
    starts++;
    from = first + 1;
    let pos = first;
    let prev = first;
    let consec = 0;
    let ok = true;
    for (let i = 1; i < ql; i++) {
      const next = target.indexOf(q[i], pos + 1);
      if (next === -1) {
        ok = false;
        break;
      }
      if (next === prev + 1) consec++;
      prev = next;
      pos = next;
    }
    if (!ok) break;
    const span = pos - first + 1;
    const maxSpan = isLong ? ql * 3 + 3 : ql * 4 + 6;
    if (span > maxSpan) continue;
    const density = ql / span;
    const consecRatio = consec / (ql - 1);
    const startBonus = first === 0 ? 0.05 : 0;
    const sc = 0.46 + density * 0.22 + consecRatio * 0.12 + startBonus;
    if (sc > best) best = sc;
  }
  return best;
}

export function scoreFieldToken(
  q: string,
  field: SearchField,
  isNumeric: boolean,
  isRarityCode: boolean,
): number {
  const t = field.compact;
  if (!t) return 0;
  if (field.exactOnly) return t === q ? 1 : 0;
  if (isRarityCode) return 0;
  if (t === q) return 1;
  if (t.startsWith(q)) return 0.94 - 0.04 * Math.min(1, (t.length - q.length) / 20);
  const nIdx = field.norm.indexOf(q);
  if (nIdx !== -1) {
    const boundary = nIdx === 0 || SEARCH_NOISE_CHAR.test(field.norm[nIdx - 1]);
    return (boundary ? 0.9 : 0.84) - 0.04 * Math.min(1, nIdx / 24);
  }
  const cIdx = t.indexOf(q);
  if (cIdx !== -1) return 0.84 - 0.04 * Math.min(1, cIdx / 24);
  if (isNumeric) return 0;
  const sub = fuzzySubseqScore(q, t, field.isLong);
  if (sub > 0) return sub;
  if (!field.allowEdit || q.length < 2) return 0;
  const maxDist = q.length <= 4 ? 1 : 2;
  const needShared = Math.max(1, q.length - maxDist);
  let bestDist = maxDist + 1;
  let bestLen = q.length;
  const checkCand = (cand: string) => {
    if (!cand || Math.abs(cand.length - q.length) > maxDist) return;
    if (q.length === 2 && cand.length !== 2) return;
    if (!sharedCharsAtLeast(q, cand, needShared)) return;
    const d = boundedDamerau(q, cand, maxDist);
    if (d < bestDist) {
      bestDist = d;
      bestLen = Math.max(q.length, cand.length);
    }
  };
  checkCand(t);
  for (const part of field.parts) checkCand(part);
  if (bestDist > maxDist && q.length >= 3 && t.length > q.length && t.length <= 24 && sharedCharsAtLeast(q, t, needShared)) {
    const minW = Math.max(2, q.length - 1);
    const maxW = Math.min(t.length, q.length + 1);
    for (let w = minW; w <= maxW; w++) {
      for (let s = 0; s <= t.length - w; s++) {
        const subCand = t.slice(s, s + w);
        if (!sharedCharsAtLeast(q, subCand, needShared)) continue;
        const d = boundedDamerau(q, subCand, maxDist);
        if (d < bestDist) {
          bestDist = d;
          bestLen = Math.max(q.length, w);
          if (bestDist === 1) break;
        }
      }
      if (bestDist === 1) break;
    }
  }
  if (bestDist <= maxDist) return 0.4 + 0.24 * (1 - bestDist / bestLen);
  return 0;
}

export function matchBinderEntry(entry: SearchEntry, tokens: string[]): SearchMatchResult | null {
  let total = 0;
  let bestExtra: SearchField | null = null;
  let bestExtraScore = 0;
  for (const tok of tokens) {
    const isNum = /^\d+$/.test(tok);
    const isRarity = SEARCH_RARITY_RE.test(tok);
    if (tok.length === 1 && !isRarity && entry.blob.indexOf(tok) === -1) return null;
    let best = 0;
    let bestField: SearchField | null = null;
    for (const f of entry.fields) {
      const s = scoreFieldToken(tok, f, isNum, isRarity);
      if (s <= 0) continue;
      const weighted = s * f.weight;
      if (weighted > best) {
        best = weighted;
        bestField = f;
      }
    }
    if (best <= 0) return null;
    total += best;
    if (
      bestField &&
      bestField.kind !== 'name' &&
      bestField.kind !== 'place' &&
      bestField.kind !== 'rarity' &&
      bestField.display &&
      best > bestExtraScore
    ) {
      bestExtraScore = best;
      bestExtra = bestField;
    }
  }
  return { score: total, extra: bestExtra };
}
