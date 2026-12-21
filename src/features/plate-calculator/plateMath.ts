export type PlateGroup = { size: number; count: number };

/** What a loaded bar comes to, measured against the typed target. */
export type LoadoutStatus = {
  /** Weight actually loaded (bar + 2 × Σ plates), in display units. */
  loadedTotal: number;
  /** target − loadedTotal; > 0 means the plates fall short of the target. */
  remainder: number;
  /** True when the target is below the bar's own weight. */
  belowBar: boolean;
};

/*
 * All arithmetic is done in integer hundredths (×100) to avoid float drift on
 * standard plate sizes (e.g. 82.5 − 20 = 62.5 → 31.25/side → 25 + 5 + 1.25
 * lands exactly). Inputs and outputs are in the user's display unit (kg or lb).
 */
const toCents = (value: number) => Math.round(value * 100);

/**
 * Greedily fits standard plates onto one side of a bar to reach a target
 * weight: plates for one side, heaviest → lightest. Empty for no target, or a
 * target the bar alone already exceeds.
 */
export function fitPlatesPerSide(
  target: number,
  bar: number,
  plateSizes: number[],
): PlateGroup[] {
  if (!Number.isFinite(target) || target <= 0 || target < bar) return [];

  // Weight to distribute across both sides, then per side, in cents.
  let perSideRemainingCents = Math.round(toCents(target - bar) / 2);
  const perSide: PlateGroup[] = [];

  for (const size of plateSizes) {
    const sizeCents = toCents(size);
    if (sizeCents <= 0) continue;
    const count = Math.floor(perSideRemainingCents / sizeCents);
    if (count > 0) {
      perSide.push({ size, count });
      perSideRemainingCents -= count * sizeCents;
    }
  }

  return perSide;
}

/** Total weight of a bar loaded with the given per-side plates (bar + 2 × Σ size×count). */
export function loadedTotalFromCounts(
  perSide: PlateGroup[],
  bar: number,
): number {
  const perSideCents = perSide.reduce(
    (sum, group) => sum + toCents(group.size) * group.count,
    0,
  );
  return (toCents(bar) + perSideCents * 2) / 100;
}

/**
 * The loaded bar against the typed target (`null` when nothing usable is
 * typed). The plates may have been fitted or added by hand, so this is always
 * measured from what is on the bar.
 */
export function loadoutStatus(
  target: number | null,
  bar: number,
  perSide: PlateGroup[],
): LoadoutStatus {
  const loadedTotal = loadedTotalFromCounts(perSide, bar);
  const belowBar = target !== null && target < bar;
  const remainder =
    target !== null && !belowBar
      ? Number((target - loadedTotal).toFixed(2))
      : 0;
  return { loadedTotal, remainder, belowBar };
}
