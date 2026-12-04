## What changed

## Why

## Verification

- [ ] Verification passes locally (`pnpm verify`: governance, domain/backend/protocol tests, both type checks/builds, bundle contracts, built-server smoke)
- [ ] Browser E2E parity passes for UI / layout / runtime changes (`pnpm test:e2e`)
- [ ] Two-device cloud E2E passes for account / persistence / group-catalog changes (`pnpm test:cloud`)
- [ ] OpenAPI and generated operation types match runtime schemas (`pnpm api:check`)
- [ ] Psychometric survey UI exposes zero scoring dimensions, weights, or calibration formulas
- [ ] Legacy progress (`human-archive-pixel-2`) and account partition recovery remain compatible
- [ ] Approved spec linked in `docs/specs/` for risk-boundary changes; durable decisions recorded in `docs/decisions/` when genuine alternatives exist
- [ ] External sources are cited at the owning code or decision record, when applicable
