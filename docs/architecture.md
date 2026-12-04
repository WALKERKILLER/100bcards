# Architecture

This document is the ordered map of the repository: composition, modules, seams, and extension points. Read it before changing structure. Per-module detail lives in the owning module's own documentation; durable decision rationale lives in [docs/decisions/](../docs/decisions/) (see [ADR-0005](decisions/0005-vite-react-typescript-modular-architecture.md)).

## Repository layout

```text
100bcards/
├── index.html                        # Minimal Vite HTML entry point (14 lines)
├── package.json                      # pnpm scripts & dependencies (Vite 6, React 19, TS 5, Zustand 5, Vitest)
├── vite.config.ts                    # Static relative build (base: './') & explicit manualChunks splitting
├── tsconfig.json                     # Strict TypeScript compiler configuration
├── public/                           # Static companion files copied verbatim into dist/
│   ├── .nojekyll                     # Direct static hosting on GitHub Pages
│   ├── privacy.html                  # Companion static legal/info page
│   ├── terms.html                    # Companion static legal/info page
│   ├── contact.html                  # Companion static legal/info page
│   └── site.css                      # Shared stylesheet for companion pages
├── src/
│   ├── main.tsx                      # React 19 root mount + modular CSS entry imports
│   ├── App.tsx                       # Root shell wiring Zustand store & imperative game engine lifecycle
│   ├── assets/fonts/                 # Externalized Archive WOFF fonts (archive-400.woff, archive-750.woff)
│   ├── styles/                       # 5 focused domain CSS modules (01-fonts-and-base .. 05-group-and-search)
│   ├── components/                   # React 19 shell & overlay components (GameShell, MultiCeremonyOverlay, GroupSummonOverlay)
│   ├── stores/                       # Zustand reactive state store (useAppStore.ts — cloud-sync & shell seam)
│   ├── core/                         # Pure TypeScript domain logic + colocated Vitest unit tests (__tests__/)
│   │   ├── types.ts                  # Shared domain types
│   │   ├── market-rules.ts           # 3-min rotating shelf, 5-min base pack cooldown, gold/group milestones
│   │   ├── binder-search.ts          # 4-tier fuzzy search, Unicode/S2T normalization, Damerau-Levenshtein
│   │   ├── group-psychometrics.ts    # Deterministic 20-question psychometric scoring & rarity curve
│   │   └── admin-auth.ts             # Passphrase gate & session boundary for Group Limited Pack admin
│   ├── data/                         # Code-split static datasets
│   │   ├── group-questions.ts        # 20 survey items, talents, MBTI list, pixel studio palettes
│   │   ├── historical-data.js        # Historical figure catalog & Latinized name tables
│   │   └── i18n-data.js              # 17-language localization tables & S2T conversion map
│   └── engine/                       # Imperative WebGL/Canvas/Web Audio runtime (bootstrap-game.js + .d.ts)
├── assets/                           # Preview visuals and repository media
├── questionnaire/                    # Psychometric design spec for the Group Limited Pack
├── scripts/                          # repo-seed governance gates + bundle/source verifier (`verify-app.mjs`)
├── docs/                             # Architecture, development, testing, MADR decisions, specs, postmortems
├── .agents/skills/                   # Resident agent skills (`repo-review`, `repo-decisions`, `repo-governance`)
└── .repo-seed/                       # Governance manifest and upgrade strategy
```

## Runtime architecture

The game builds via **Vite 6** (`pnpm build`) into a self-contained static bundle in `dist/` (`base: './'`) that can be served at `/` or any subpath with zero backend requirements:

1. **Application shell & state (`src/App.tsx`, `src/components/`, `src/stores/`)**
   - `GameShell.tsx`, `MultiCeremonyOverlay.tsx`, and `GroupSummonOverlay.tsx` own the semantic DOM structure, including `<dialog id="dialog" closedby="any">` for native light-dismiss dialogs (with feature-detected fallback in the runtime).
   - `useAppStore.ts` (Zustand) mirrors reactive snapshots (`screen`, `groupCount`, `adminUnlocked`, `totalDraws`, `level`, `syncStatus`) and is the primary integration point for upcoming user-account and cloud-sync UI.
2. **Pure TypeScript domain core (`src/core/`)**
   - **Market rules (`market-rules.ts`)**: 3-minute rotating shelf (`SHELF_INTERVAL = 3 * 60 * 1000`), 5-minute basic-pack cooldown (`BASE_CD`), and parallel level-milestone free-claim ladders for `黄金名人包` (`goldFamous:1`) and `群友限定包` (`group:1`).
   - **Fuzzy binder search (`binder-search.ts`)**: Unicode NFKD / full-width / S2T–T2S normalization, 4-tier matching (exact/prefix, substring, subsequence, bounded Damerau–Levenshtein), multi-token `AND`, and exact rarity tokens.
   - **Psychometric scoring (`group-psychometrics.ts`)**: Deterministic 20-question scoring, Q19 L-scale compression, six-attribute generation, group talents, and rarity curve.
   - **Admin boundary (`admin-auth.ts`)**: Passphrase verification (`verifyGroupAdminPass`) and `sessionStorage` session isolation (`isGroupAdmin`).
3. **Code-split static data (`src/data/`) & externalized assets (`src/assets/fonts/`)**
   - `historical-data.js` and `i18n-data.js` split into immutable content-hashed Vite chunks (`data-historical-*.js`, `data-i18n-*.js`) so code edits do not invalidate megabytes of cached localization/historical data.
   - Binary `Archive` WOFF fonts are served as external hashed files with `font-size-adjust: from-font` for layout stability.
4. **Imperative WebGL / Canvas / Audio runtime (`src/engine/bootstrap-game.js`)**
   - Owns the 60fps WebGL 3D booster pack renderer (including custom starry-gold `群友限定包`), procedural `84×44` animated pixel portraits, `26×26` QQ-avatar pixelizer, 3-act 10-pull ceremony, fullscreen anime-gacha group summon ceremony (`#groupSummon`), and Web Audio synthesizer.
   - Below-the-fold binder cards and trophy rows use `content-visibility: auto` + `contain-intrinsic-size` for smooth scrolling.
5. **Persistence & future Cloud Sync seam**
   - Player progress persists in `localStorage` under key `human-archive-pixel-2` with full JSON export/import/reset.
   - **Planned extension seam**: `src/core/admin-auth.ts`, `src/stores/useAppStore.ts`, and `storeSave()`/`load()` in `src/engine/bootstrap-game.js` are the documented boundaries where the upcoming account system and cloud-sync layer will attach (governed by an Approved spec in `docs/specs/`).

## Conventions

- New behavior goes on documented extension points; a decision record is required when a core-flow change chooses among meaningful alternatives.
- Pure domain rules belong in `src/core/` with colocated Vitest unit tests; keep imperative WebGL/Canvas rendering isolated inside `src/engine/`.
- Explicit > implicit at boundaries: defaulting is an explicit step in the owning implementation, never a hidden fallback.
- Registrations are effects: every contribution goes through the owning registry and returns a disposer.

## Change procedure

1. Trace the current owners of the flow you change.
2. For a risk-boundary change, obtain an Approved spec in [docs/specs/](../docs/specs/).
3. Record durable design choices in [docs/decisions/](../docs/decisions/) when genuine alternatives exist.
4. Update this document and the owning module docs in the same change.
5. Run `pnpm verify`; add the smallest sufficient evidence for the behavior and risk, not tests for line count.
