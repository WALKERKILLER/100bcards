const SINGLE_ONLY_PACK_PREFIXES: ReadonlySet<string> = new Set(['past', 'namesake']);

export function isSingleOnlyPack(packKey: string): boolean {
  const prefix = String(packKey).split(':')[0];
  return SINGLE_ONLY_PACK_PREFIXES.has(prefix);
}

export function isMultiEligiblePack(packKey: string, count: number): boolean {
  return count >= 2 && !isSingleOnlyPack(packKey);
}

/**
 * Orders owned pack keys (`count > 0`) for the home tray and pack auto-advance.
 *
 * - When `prioritizeMulti` is false: preserves legacy order (`base:1` first, then acquisition order).
 * - When `prioritizeMulti` is true: puts multi-draw-eligible packs (`count >= 2` and not single-only)
 *   first, sorted by pack count descending (`base:1` wins ties, then stable acquisition order),
 *   followed by remaining single-pack / single-only slots (`base:1` first, then acquisition order).
 */
export function orderOwnedPacks(
  packs: Readonly<Record<string, number>>,
  options: { prioritizeMulti: boolean },
): string[] {
  const keys = Object.keys(packs).filter((key) => (packs[key] ?? 0) > 0);
  if (!options.prioritizeMulti) {
    return keys.includes('base:1') ? ['base:1', ...keys.filter((k) => k !== 'base:1')] : keys;
  }

  const indexOf = new Map<string, number>();
  keys.forEach((key, idx) => indexOf.set(key, idx));

  const multi: string[] = [];
  const single: string[] = [];
  for (const key of keys) {
    if (isMultiEligiblePack(key, packs[key] ?? 0)) multi.push(key);
    else single.push(key);
  }

  multi.sort((a, b) => {
    const diff = (packs[b] ?? 0) - (packs[a] ?? 0);
    if (diff !== 0) return diff;
    if (a === 'base:1') return -1;
    if (b === 'base:1') return 1;
    return (indexOf.get(a) ?? 0) - (indexOf.get(b) ?? 0);
  });

  const orderedSingle = single.includes('base:1')
    ? ['base:1', ...single.filter((k) => k !== 'base:1')]
    : single;

  return [...multi, ...orderedSingle];
}

/**
 * Picks the next active pack after completing a multi-draw on `justDrawnPack`.
 *
 * When `prioritizeMulti` is true:
 * - Stays on `justDrawnPack` if it still has `>= 2` packs left (so the player finishes the stack).
 * - Otherwise auto-advances straight to the highest-count remaining multi-eligible pack, enabling
 *   uninterrupted multi-pull chaining without manually hunting through the tray.
 * - Falls back to `justDrawnPack` (if 1 pack remains) or the first ordered owned pack / `'base:1'`.
 */
export function pickNextPackAfterMulti(
  packs: Readonly<Record<string, number>>,
  justDrawnPack: string,
  prioritizeMulti: boolean,
): string {
  const currentCount = packs[justDrawnPack] ?? 0;
  if (prioritizeMulti) {
    if (isMultiEligiblePack(justDrawnPack, currentCount)) return justDrawnPack;
    const ordered = orderOwnedPacks(packs, { prioritizeMulti: true });
    const nextMulti = ordered.find((key) => isMultiEligiblePack(key, packs[key] ?? 0));
    if (nextMulti) return nextMulti;
    if (currentCount > 0) return justDrawnPack;
    return ordered[0] ?? 'base:1';
  }
  if (currentCount > 0) return justDrawnPack;
  const ordered = orderOwnedPacks(packs, { prioritizeMulti: false });
  return ordered[0] ?? 'base:1';
}
