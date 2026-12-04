# 0007. Calibrate Group Psychometric Rarity Distribution Around R/SR

## Status
Accepted
Class: feature

## Context and Problem Statement

The Group Limited Pack (`群友限定包`) scores published participants from a 20-question psychometric questionnaire in [`src/core/group-psychometrics.ts`](../../src/core/group-psychometrics.ts). In the initial release, `rarityIndex` used an equal-weight 6-dimension average of $-\log_{10}(p_d)$ paired with steep small-pool (`N < 10`) absolute thresholds (`[0.52, 0.78, 1.08, 1.45]`) and a sharp jump to relative cohort percentiles at `N >= 10` (`[0.05, 0.15, 0.35, 0.70]`).

Because realistic respondents answer near the prior mean (`6.0` per dimension) and forced-choice items (Q13–Q18) trade off dimensions against each other, small pools (`N < 10`) placed nearly every honest member into `N` with scores compressed near `38–46`, while specialist profiles with standout strengths were dragged down by honest self-assessments in weaker dimensions.

## Decision Drivers

- Center the steady-state distribution on `R` and `SR` (~64–66% combined), keeping `N` (~18–22%) and `SSR/UR` (~14–16%) as distinct minorities.
- Reward memorable specialist strengths without breaking Q19 anti-inflation (`0.82` L-scale compression for all-max "perfect persona" submissions).
- Eliminate the sudden rarity cliff when a published pool grows from `9` to `10` members.
- Spread card scores naturally across each tier's score band rather than pinning cards to the bottom edge.
- Provide an explicit operator command to recompute materialized `group_cards` projections in SQLite after scoring calibration changes.

## Considered Options

1. **All-around + Top-2 weighted `rarityIndex` with aligned small-pool and cohort curves (chosen)**
2. **Lower only the `N < 10` thresholds while keeping equal-weight 6-dimension averaging**
3. **Use pure relative ranking starting at `N >= 2`**

## Decision Outcome

Chosen option: **Option 1 — All-around + Top-2 weighted `rarityIndex` with aligned small-pool and cohort curves**, paired with an explicit `manage.mjs recompute-pool` operator command.

Specifically, [`src/core/group-psychometrics.ts`](../../src/core/group-psychometrics.ts) now computes:

- `rarityIndex = 0.58 * mean(-log10(p_0..5)) + 0.42 * mean(top2(-log10(p))) + q20Flavor`
- Small-pool (`N < 10`) absolute cutoffs `SMALL_POOL_RI_THRESHOLDS = [0.45, 0.66, 0.95, 1.22]` (~22% `N`, ~32% `R`, ~32% `SR`, ~11.5% `SSR`, ~2.5% `UR` on realistic 20k survey profiles).
- Cohort (`N >= 10`) relative cutoffs `COHORT_PERCENTILE_CUTOFFS = [0.05, 0.16, 0.48, 0.82]` (5% `UR`, 11% `SSR`, 32% `SR`, 34% `R`, 18% `N`).
- Within-tier score normalization mapped against each tier's own `rarityIndex` window (blended 50/50 with within-tier rank progress when `N >= 10`).

To refresh existing persisted projections cleanly without manual edits or forced member re-publication, [`server/service.ts`](../../server/service.ts) exposes `recomputePublishedPool()` and [`server/manage.ts`](../../server/manage.ts) exposes `recompute-pool` (`pnpm db:recompute-pool`), updating `group_cards` and bumping `pool_revision` atomically.

## Pros and Cons of the Options

### Option 1: All-around + Top-2 weighted `rarityIndex` with aligned curves

- Good: Puts ~64–66% of realistic respondents in `R/SR` across both small and large pools, with minimal transition jump at `N = 10`.
- Good: Recognizes spiky/specialist personalities alongside well-rounded respondents while preserving Q19 L-scale damping.
- Good: Within-tier score normalization gives meaningful score differentiation across every tier band.
- Bad: Existing deployed SQLite databases require running `recompute-pool` once after upgrade so materialized `group_cards` reflect the new curve.

### Option 2: Lower only `N < 10` thresholds under equal-weight averaging

- Good: Smaller formula diff.
- Bad: Continues to penalize honest specialist profiles because Q13–Q18 forced duels are net-constraining on individual dimensions.
- Bad: Leaves within-tier scores clumped toward the bottom of `N` (`38–46`) and preserves the `30% N` floor at `N >= 10`.

### Option 3: Pure relative ranking from `N >= 2`

- Good: Always guarantees spread in tiny pools.
- Bad: Unstable early experience — adding a second or third friend can wildly swing an existing card from `UR` to `N`, and a 3-person pool of modest answers would force an artificial `UR`.

## Links

- Implementation: [`src/core/group-psychometrics.ts`](../../src/core/group-psychometrics.ts)
- Unit tests: [`src/core/__tests__/group-psychometrics.test.ts`](../../src/core/__tests__/group-psychometrics.test.ts)
- Operator recomputation: [`server/manage.ts`](../../server/manage.ts) and [deployment runbook](../deployment.md)
- Prior group-pack & sync decisions: [0004](0004-root-single-edition-and-group-pack.md), [0006](0006-self-hosted-sqlite-and-revisioned-sync.md)
