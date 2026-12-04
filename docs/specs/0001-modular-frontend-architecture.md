# Modular Frontend Architecture Migration

Artifact-Version: 1
Status: Implemented

## Intent

Replace the 17,020-line monolithic `index.html` with a maintainable **Vite + TypeScript + React 19 + Zustand** frontend while preserving 100% of existing gameplay, visual styling, local save compatibility (`human-archive-pixel-2`), and static root-path hosting.

- **In scope**: Vite build setup (`pnpm`), binary font extraction (`src/assets/fonts/`), modular CSS (`src/styles/`), static data splitting (`src/data/`), pure TypeScript core modules (`src/core/`) with Vitest unit tests, imperative WebGL/Canvas/Audio engine boundary (`src/engine/`), React 19 + Zustand application shell (`src/App.tsx`, `src/components/`, `src/stores/`), web-platform upgrades, and CI/test gate updates.
- **Non-goals**: Changing game mechanics, altering save schema compatibility, or implementing the backend cloud-sync server in this milestone (that will receive its own spec).

## Contract

1. **Root-path static output**: `pnpm build` produces a self-contained static bundle in `dist/` with `base: './'`, including `index.html`, hashed `.woff` fonts in `assets/`, companion static pages (`privacy.html`, `terms.html`, `contact.html`, `site.css`), and `.nojekyll`.
2. **Feature & visual parity**: Home pack stage (WebGL 3D drag-to-tear + single/10-pull dual buttons), 3-act 10-pull ceremony with sticky mobile bottom actions, 4-tier fuzzy binder search, 3-minute rotating market (`goldFamous` & `group` parity + live pool count), trophies/levels/chests, and the Group Limited Pack (consent-gated 20-question survey with zero leaked subtext, QQ pixelizer & pixel avatar studio, fullscreen anime-gacha summon ceremony + 3D card reveal, passphrase-gated admin console) behave identically with zero console/runtime errors.
3. **Pure core modules & unit tests**: `src/core/market-rules.ts`, `src/core/binder-search.ts`, `src/core/group-psychometrics.ts`, and `src/core/admin-auth.ts` are pure TypeScript modules imported directly by the runtime and covered by Vitest unit tests (`pnpm test`).
4. **Modern web platform upgrades**:
   - `<dialog id="dialog" closedby="any">` with `!('closedBy' in HTMLDialogElement.prototype)` light-dismiss fallback.
   - External `.woff` fonts paired with `font-size-adjust: from-font` to minimize layout shift.
   - `content-visibility: auto` + `contain-intrinsic-size` applied strictly to below-the-fold binder/trophy items.
5. **Save backward-compatibility**: Existing `localStorage` data under key `human-archive-pixel-2` loads without migration loss.

## Plan

1. Initialize Vite + React 19 + TypeScript + Zustand + Vitest via `pnpm`.
2. Extract binary WOFF fonts to `src/assets/fonts/`, companion static files to `public/`, CSS to `src/styles/`, and large static datasets to `src/data/`.
3. Implement and unit-test pure domain modules in `src/core/`.
4. Wire `src/engine/bootstrap-game.js` to consume `src/core/` and `src/data/`, mounted cleanly from React 19 + Zustand (`src/App.tsx`, `src/components/GameShell.tsx`, `src/stores/useAppStore.ts`).
5. Verify with `pnpm test`, `pnpm build`, `node scripts/verify-app.mjs`, `node scripts/run-gates.mjs`, and headless Chromium E2E across desktop and mobile viewports.

## Verification

- `pnpm test` (Vitest unit tests for `src/core/*`)
- `pnpm build` (TypeScript type-check + Vite production bundle into `dist/`)
- `node scripts/verify-app.mjs` (built bundle & source contract verification)
- `node scripts/run-gates.mjs` (all `repo-seed` governance gates)
- Headless Chromium E2E against built `dist/` on desktop (`1280×860`) and mobile (`430×900`) verifying 0 console errors, font loading, 10-pull sticky bar, fuzzy search, 3-min market, and Group Limited Pack survey + summon + admin console.

## Evidence

- Decision record: [ADR-0005](../decisions/0005-vite-react-typescript-modular-architecture.md)
- Unit tests: `pnpm test` — 4 test suites (`market-rules`, `admin-auth`, `binder-search`, `group-psychometrics`), 12/12 passing (also caught and fixed a legacy falsy-zero bug on Q19 `ans[18] === 0`).
- Production build: `pnpm build` (`tsc --noEmit && vite build`) succeeds with `dist/index.html` (0.91 kB) and code-split `vendor-react`, `data-historical`, `data-i18n`, `game-engine`, and external `.woff` font chunks.
- Contract & governance gates: `node scripts/verify-app.mjs` and `node scripts/run-gates.mjs` pass cleanly.
- Headless Chromium E2E: verified on built `dist/` at desktop (`1280×860`) and mobile (`430×900`) with 0 console errors, 0 failed requests, both external WOFF fonts loaded, WebGL pack rendered, 10-pull ceremony & sticky mobile bar (`bottom: 900`), fuzzy binder search, 3-minute rotating market + live pool count, and full Group Limited Pack survey → summon ceremony → 3D card reveal → passphrase-gated admin console.
