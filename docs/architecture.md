# Architecture

This document is the ordered map of the repository: composition, modules, seams, and extension points. Read it before changing structure. Per-module detail lives in the owning module's own documentation; durable decision rationale lives in [docs/decisions/](../docs/decisions/) (see [ADR-0005](decisions/0005-vite-react-typescript-modular-architecture.md)).

## Repository layout

```text
100bcards/
├── index.html                        # Minimal Vite HTML entry point (14 lines)
├── package.json                      # Frontend/backend commands and pinned server dependencies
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
│   ├── assets/                       # Externalized Archive WOFF fonts & Honor of Kings pack crest assets
│   ├── styles/                       # Domain CSS (01..08), including 06-cloud.css, 07-hok-pack.css & 08-christmas-theme.css
│   ├── components/                   # React shell, ceremonies, and AccountPanel
│   ├── stores/                       # Zustand engine/shell snapshots
│   ├── sync/                         # Cloud controller, account-local persistence, and protocol tests
│   ├── core/                         # Pure TypeScript domain logic + colocated Vitest unit tests (__tests__/)
│   │   ├── types.ts                  # Shared domain types
│   │   ├── market-rules.ts           # 3-min rotating shelf, 5-min base pack cooldown, gold/group/meme/hok milestones
│   │   ├── hok-pack.ts               # Honor of Kings pack draws, quality leap, shards/shop, crystals & 12 trophy evaluators
│   │   ├── seasonal-theme.ts         # Christmas Day (Dec 25) seasonal easter egg resolver & postcard greetings
│   │   ├── christmas-pack.ts         # Christmas Eve Quintet 5-card limited set (920B namespace) & guaranteed unowned draws
│   │   ├── binder-categories.ts      # Two-level binder taxonomy (Humans, Friends, Memes, HoK, Christmas) & O(1) key classifiers
│   │   ├── binder-search.ts          # 4-tier fuzzy search, Unicode/S2T normalization, Damerau-Levenshtein
│   │   ├── group-psychometrics.ts    # Deterministic 20-question psychometric scoring & rarity curve
│   │   ├── admin-auth.ts             # Standalone local roster preview gate
│   │   ├── cloud-contract.ts         # Save/draft validation and display-only projections
│   │   ├── legacy-cloud.ts           # Disjoint legacy-card identity conversion
│   │   └── group-scoring.ts          # Shared server/engine scoring dependencies
│   ├── data/                         # Code-split static datasets
│   │   ├── group-questions.ts        # 20 survey items, talents, MBTI list, pixel studio palettes
│   │   ├── abilities.js              # Shared original ability registry
│   │   ├── historical-data.js        # Historical figure catalog & Latinized name tables
│   │   ├── meme-data.js              # Curated 50-card Internet Meme Pack dataset (with source attribution)
│   │   ├── hok-skins.json            # 728-skin Honor of Kings catalog split into immutable data-hok chunk
│   │   ├── s2t-data.js               # Simplified->Traditional CJK lookup tables (eagerly loaded for fuzzy search)
│   │   └── i18n-data.js              # 17-language localization tables (lazy-loaded on demand for non-zh locales)
│   └── engine/                       # Imperative WebGL/Canvas/Web Audio runtime (bootstrap-game.js, hok-portrait.ts, christmas-portrait.ts)
├── server/                           # Hono/Better Auth API, SQLite service/events, migrations, tests
├── dist-server/                      # Generated Node entry points and copied SQL migrations
├── assets/                           # Preview visuals and repository media
├── questionnaire/                    # Psychometric design spec for the Group Limited Pack
├── scripts/                          # repo-seed governance gates + bundle/source verifier (`verify-app.mjs`)
├── docs/                             # Architecture, development, testing, MADR decisions, specs, postmortems
├── .agents/skills/                   # Resident agent skills (`repo-review`, `repo-decisions`, `repo-governance`)
└── .repo-seed/                       # Governance manifest and upgrade strategy
```

## Runtime architecture

The default build emits a standalone static bundle in `dist/` (`base: './'`) and optional backend entries in `dist-server/`. Standalone play needs only `dist/` and supports root/subpath hosting. Building with `VITE_CLOUD_ENABLED=true` enables same-origin `/api` integration and requires root-path deployment; see [deployment](deployment.md).

1. **Application shell & state (`src/App.tsx`, `src/components/`, `src/stores/`)**
   - `GameShell.tsx`, `MultiCeremonyOverlay.tsx`, and `GroupSummonOverlay.tsx` own the semantic DOM structure, including `<dialog id="dialog" closedby="any">` for native light-dismiss dialogs (with feature-detected fallback in the runtime).
   - `useAppStore.ts` (Zustand) mirrors engine snapshots. `AccountPanel.tsx` subscribes to the cloud controller for invitation registration, login, enrollment, recovery, and account-data actions. `AdminPanel.tsx` owns invitation and scoped API-credential tools.
2. **Pure TypeScript domain core (`src/core/`)**
   - **Market rules (`market-rules.ts`)**: 3-minute rotating shelf (`SHELF_INTERVAL = 3 * 60 * 1000`), 5-minute basic-pack cooldown (`BASE_CD`), and parallel level-milestone free-claim ladders for `黄金名人包` (`goldFamous:1`), `群友限定包` (`group:1`), `网络迷因包` (`meme:1`), and `王者卡包` (`hok:1`, Lv.1 starter ×5 + purple special-pack shelf).
   - **Honor of Kings pack core (`hok-pack.ts`)**: 728-skin catalog lookup (`910_000_000_000` namespace), same-hero quality leap (`14%`), duplicate-to-shard conversion, 3-minute rotating 4-slot unowned Shard Shop, 60-draw Luck Meter -> Honor Crystal UR self-selection, and 12 dedicated trophy evaluators.
   - **Fuzzy binder search (`binder-search.ts`)**: Unicode NFKD / full-width / S2T–T2S normalization, 4-tier matching (exact/prefix, substring, subsequence, bounded Damerau–Levenshtein), multi-token `AND`, and exact rarity tokens.
   - **Psychometric scoring (`group-psychometrics.ts`)**: Deterministic 20-question scoring, Q19 L-scale compression, six-attribute generation, group talents, and an R/SR-centered rarity curve blending all-around mean (`58%`) with top-2 standout strengths (`42%`); see [ADR 0007](decisions/0007-group-psychometric-rarity-calibration.md).
   - **Admin boundary (`admin-auth.ts`)**: Passphrase verification (`verifyGroupAdminPass`) and `sessionStorage` session isolation (`isGroupAdmin`).
3. **Code-split static data (`src/data/`) & externalized assets (`src/assets/fonts/`)**
   - `historical-data.js` (including `meme-data.js`), `hok-skins.json`, and `i18n-data.js` split into immutable content-hashed Vite chunks (`data-historical-*.js`, `data-hok-*.js`, `data-i18n-*.js`) so code edits do not invalidate cached catalog or localization data. `s2t-data.js` stays eager for fuzzy CJK search while `i18n-data.js` lazy-loads on demand for non-`zh` locales.
   - Binary `Archive` WOFF fonts are served as external hashed files with `font-size-adjust: from-font` for layout stability.
4. **Imperative WebGL / Canvas / Audio runtime (`src/engine/bootstrap-game.js`)**
   - Owns the 60fps WebGL 3D booster pack renderer (including custom starry-gold `群友限定包`), procedural `84×44` animated pixel portraits, `26×26` QQ-avatar pixelizer, 3-act 10-pull ceremony, fullscreen anime-gacha group summon ceremony (`#groupSummon`), and Web Audio synthesizer.
   - Below-the-fold binder cards and trophy rows use `content-visibility: auto` + `contain-intrinsic-size` for smooth scrolling.
5. **Persistence and optional cloud synchronization**
   - Standalone progress uses `human-archive-pixel-2`. Cloud mode reads legacy data without modifying that key, remaps local-only group IDs, and separates guest/account snapshots in IndexedDB with a synchronous progress mirror and a Web Lock preventing concurrent player tabs.
   - `src/sync/client.ts` owns conditional snapshot uploads, durable pending requests, explicit conflict recovery, private card drafts, and SSE-driven refresh. Account changes reload the engine after local persistence; the engine's disposer is not a complete hot-swap boundary.
   - Engine hooks capture sanitized progress and defer public catalog replacement until a safe reveal boundary. Personal progress and public card catalogs have separate ownership.
6. **Optional backend (`server/`)**
   - `app.ts` owns Better Auth password sessions, HTTP authorization, input limits, and session-scoped SSE. `identity.ts` owns invitation redemption, CAPTCHA binding, account names, and scoped administrator credentials. `service.ts` owns revisioned saves, private drafts, automatic publication, and redacted withdrawn identities.
   - `db.ts` and checked-in SQL migrations own a single local SQLite connection using WAL/FULL. `events.ts` shares one committed-event dispatcher across connections; notifications carry invalidations, never save bodies or answers.
   - `main.ts` composes API and static serving. `manage.ts` owns migrations, initial invitations/roles, online backups, restore timeline fencing, and published group-pool recomputation (`recompute-pool`). `api-schema.ts` supplies request validation and the generated [OpenAPI reference](api/README.md). Runtime contracts live in [account behavior](specs/0002-accounts-and-cloud-sync.md), [the technical protocol](specs/0003-self-hosted-sync-architecture.md), and [invitation accounts](specs/0004-invitation-accounts-and-openapi.md); operating procedures live in [deployment](deployment.md).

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
