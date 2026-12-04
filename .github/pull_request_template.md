## What changed

## Why

## Verification
- [ ] Full verification passes locally (`pnpm verify`: governance gates, Vitest unit tests, `tsc --noEmit` + Vite build, bundle contract checks)
- [ ] Browser E2E parity passes for UI / layout / runtime changes (`pnpm test:e2e`)
- [ ] Psychometric survey UI exposes zero scoring dimensions, weights, or calibration formulas
- [ ] `localStorage` save schema (`human-archive-pixel-2`) remains backward-compatible
- [ ] Approved spec linked in `docs/specs/` for risk-boundary changes; durable decisions recorded in `docs/decisions/` when genuine alternatives exist
- [ ] External sources are cited at the owning code or decision record, when applicable
