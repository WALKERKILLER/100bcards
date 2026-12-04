# Testing policy

Tests are executable evidence that a meaningful regression becomes visible before delivery. Optimize for risk-adjusted signal over the test's lifetime, not test count, line coverage, or assertion volume. Repository-wide entry commands live in the root [AGENTS.md](../AGENTS.md); this document owns test selection and topology.

## Test selection

Name the behavior or invariant at risk before writing a test. Choose the lowest boundary that can observe it with production-like composition: pure decisions belong in unit tests, module contracts and stateful boundaries in integration tests, and public entry points or cross-system flows in end-to-end tests. One behavior has one primary evidence home; add defense in depth only when a public contract, security boundary, migration, escaped incident, or similarly costly risk justifies the duplication.

| Risk shape | Primary evidence |
|---|---|
| Pure logic, decisions, and state transitions | Colocated Vitest unit tests in `src/core/__tests__/` |
| Save ownership, SQLite publication, and recovery | `server/__tests__/` and `src/sync/__tests__/` |
| Module contracts, TypeScript interfaces, bundle output | `pnpm build` (`tsc --noEmit && vite build`) + `node scripts/verify-app.mjs` |
| Public UI entry points and cross-system flows | Headless Chromium E2E against the built `dist/` bundle |
| Governance & documentation integrity | `node scripts/run-gates.mjs` |

## Test topology

- **Unit tests (`pnpm test` / Vitest)**: Fast deterministic unit tests colocated under `src/core/__tests__/` covering `market-rules.ts` (3-min shelf cadence, parallel `goldFamous`/`group`/`meme` milestone claims, cooldown math, and 50-card Internet Meme Pack dataset invariants), `admin-auth.ts` (passphrase verification, session isolation, updates), `binder-search.ts` (4-tier fuzzy matching, Unicode/S2T normalization, Damerau–Levenshtein typos, rarity token filters), and `group-psychometrics.ts` (deterministic scoring, Q19 L-scale compression including option `0`, R/SR-centered small-pool and `N >= 10` cohort distributions, specialist weighting, within-tier score spread).
- **Type-check & build (`pnpm build`)**: Strict `tsc --noEmit` plus Vite production bundling into `dist/` with explicit chunk splitting (`vendor-react`, `data-historical`, `data-i18n`, `game-engine`) and hashed `.woff` font assets.
- **Static & bundle contract gate (`node scripts/verify-app.mjs`)**: Zero-dependency Node >= 18 script asserting modular source invariants (3-minute shelf interval, `group` pack in `gold` shelf pool, zero leaked psychometric subtext markers in `src/data/group-questions.ts`, `<dialog closedby="any">`, external `.woff` fonts + `font-size-adjust`, sticky `.multi-actions`, `content-visibility: auto`) and built `dist/` completeness (`base: './'` relative URLs, `.nojekyll`, companion pages, hashed chunks & fonts).
- **Governance gates (`node scripts/run-gates.mjs`)**: Verifies `.repo-seed/manifest.json` integrity, relative documentation links, placeholder hygiene, MADR decision format, spec contracts, and postmortem records.
- **Browser end-to-end verification (`pnpm test:e2e` / `node scripts/verify-e2e.mjs`)**: Zero-dependency Node >= 22 CDP suite that serves `dist/` on an ephemeral local port and drives headless Chromium/Chrome across desktop (`1280×860`) and mobile (`430×900`) viewports, asserting external WOFF font loading, `<dialog closedby="any">`, WebGL pack rendering, single/multi draw, favorites, fuzzy binder search, multi-language switching, trophy/data dialogs, 3-minute market claims, Group Limited Pack survey → summon ceremony → 3D card reveal → passphrase-gated admin console, `localStorage` reload persistence, mobile sticky bar geometry, and zero console/network errors. Runs automatically in CI on every push and pull request.
- **Cloud boundaries (`pnpm test`)**: Real Better Auth password sessions and SQLite transactions verify invitation redemption races, CAPTCHA binding/expiry/reuse, role/scoped-token revocation, session-derived ownership, origin rejection, save CAS/idempotency/reset, semantic question edits including zero, stable cosmetic stats/identity, withdrawal/deletion, bounded scoped event replay, and an online WAL backup/restore. Controller tests cover stale login responses and uncertain draft/publication acknowledgements.
- **API contract (`pnpm api:check`)**: Recreates OpenAPI and generated TypeScript operations from the runtime schemas and rejects drift. Server integration tests also check representative public/private response schemas and declared security boundaries.
- **Built server (`pnpm test:server`)**: Runs `dist-server/manage.mjs` and `dist-server/main.mjs` against temporary on-disk SQLite, including operator invitation/role commands, then probes API and static entries. This check requires `pnpm build`.
- **Cloud browsers (`pnpm test:cloud`)**: Builds a separate cloud-enabled frontend and drives independent desktop/mobile browser profiles against the real API and SQLite with controlled CAPTCHA randomness. Checks invitation registration/password login, administrator issuance, legacy preservation, enrollment, automatic card publication, single-question/cosmetic edits, live catalog changes, pending reveals, withdrawal/republication, personal progress, and conflict recovery. CI runs this in `Unit Tests & Build`; `Headless Browser E2E` retains standalone coverage.

The cloud suite fixes the frontend clock so market rotation cannot introduce unrelated progress writes during synchronization scenarios; server clocks, sessions, and timers remain real. It exercises the first desktop summon with normal motion, then uses the supported reduced-motion preference for synchronization scenarios and the secondary mobile profile. This bounds software-GPU work while retaining rendering and HTTP/SSE behavior. The standalone suite covers normal single/multi-pull animation and mobile action-bar geometry.

Actual reverse-proxy streaming, CAPTCHA usability on physical devices, disk-loss recovery time, and resource/latency targets on the 2-CPU/2-GB host require a separately authorized deployment rehearsal. Local browser and database tests do not establish those properties.

## Evidence rules

- Assert observable outcomes: return values, errors, persisted state, files, process exit status, rendered output, or externally visible side effects. Internal call counts and private ordering are evidence only when they are themselves a contract.
- Test the real entry path where packaging, process setup, configuration, or wiring can fail. A hand-wired harness cannot prove the shipped entry point works.
- Mock only expensive or non-deterministic boundaries such as the network, clock, or an external API; keep owned composition downstream of that boundary real.
- Select representative equivalence classes, boundaries, invalid inputs, state transitions, and recovery points instead of enumerating incidental examples.
- A regression test fails for the escaped behavior before the fix and passes afterward. It proves the cause, not merely that some nearby output changed.
- When a change should preserve a file or state, assert it remains byte-identical or semantically identical as the contract requires.

## Maintenance budget

- Coverage reports locate unobserved code; they are not a target and do not establish test quality.
- Remove or merge tests when their behavior disappears, another test becomes the primary evidence, or they constrain implementation without protecting a contract.
- A flaky test is a broken signal. Fix its uncontrolled boundary or quarantine it with an owner and repair condition; never normalize blind retries.
- Keep the fast path focused enough for local use. Expensive techniques such as fuzzing, mutation, visual regression, load testing, and large environment matrices require a repository risk that pays for their continuing cost.

## When a test is required

Every behavior change adds or updates the smallest test set that proves its affected contract. Every bug fix carries a regression test unless the failure is already deterministically reproduced by an existing test; document that existing evidence when no new test is needed. Documentation-only and mechanical changes use the relevant semantic review and gates rather than manufacturing behavior tests.
