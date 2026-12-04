# Architecture

This document is the ordered map of the repository: composition, modules, seams, and extension points. Read it before changing structure. Per-module detail lives in the owning module's own documentation; durable decision rationale lives in [docs/decisions/](../docs/decisions/).

## Repository layout

```text
100bcards/
├── index.html                  # Self-contained root web app (HTML + CSS + WebGL/Canvas + JS)
├── privacy.html                # Companion static legal/info page
├── terms.html                  # Companion static legal/info page
├── contact.html                # Companion static legal/info page
├── site.css                    # Shared stylesheet for companion pages
├── .nojekyll                   # Enables direct static hosting on GitHub Pages
├── assets/                     # Preview visuals and repository media
├── questionnaire/              # Psychometric design spec for the Group Limited Pack
├── scripts/                    # repo-seed governance gates + app verification (`verify-app.mjs`)
├── docs/                       # Architecture, development, testing, MADR decisions, specs, postmortems
├── .agents/skills/             # Resident agent skills (`repo-review`, `repo-decisions`, `repo-governance`)
└── .repo-seed/                 # Governance manifest and upgrade strategy
```

## Runtime architecture (`index.html`)

The game ships as a **root-routed, zero-dependency, offline-first single-file web application** (`index.html`). All gameplay runs locally in the browser with no build step:

1. **Rendering & presentation layer**
   - **WebGL 3D Pack Renderer**: Procedural holographic/foiled 3D booster pack geometry and real-time drag-to-tear interaction, including custom starry-gold artwork for `群友限定包` (`PACK_KINDS.group`).
   - **Canvas Pixel Portrait Engine**: Procedural `84×44` animated pixel scenes, plus a `26×26` quantized QQ-avatar pixelizer (with local upload fallback) and an interactive pixel character studio.
   - **3-Act 10-Pull Ceremony & Sticky Action Bar**: Fullscreen opening star-field transition (`#multiCeremony`) → responsive `5×2` desktop / `2×5` mobile 3D card-flip reveal grid (`#multiView`) → viewport-pinned sticky bottom controls (`.multi-actions`).
2. **Collection & search layer**
   - **Fuzzy Binder Search**: Memory-cached normalized search index (`binderSearchIndex`) warmed via `requestIdleCallback`, supporting Unicode NFKD / full-width / S2T-T2S normalization, 4-tier matching (exact/prefix, substring, subsequence, bounded Damerau-Levenshtein), multi-token AND, exact rarity tokens, and IME composition guards.
3. **Economy & rotating market layer**
   - **Rotating Market (`#marketView`)**: Original 3-column 6-slot rotating shelf with a shortened **3-minute** reset interval (`SHELF_INTERVAL = 3 * 60 * 1000`), 5-minute basic-pack cooldown (`#baseOffer`), and parallel level-milestone free-claim ladders for `黄金名人包` (`goldFamous:1`) and `群友限定包` (`group:1`). Both share the `gold` shelf pool (`PACK_KINDS.group.shelf = 'gold'`).
4. **Group Limited Pack & Role-Gated Administration**
   - **Psychometric Survey & Scoring Engine (`computeGroupCards`)**: 20-question consent-gated survey (zero hidden scoring cues exposed in UI) → deterministic rarity/stat/talent computation → anime-gacha fullscreen summon ceremony (`#groupSummon`) → interactive 3D card reveal.
   - **Normal User vs Admin Boundary (`verifyGroupAdminPass`)**: Default normal-user view exposes only the survey and read-only pool card count; roster management (search, card preview, JSON export/import, removal, wipe, passphrase change) is isolated behind the passphrase gate (`sessionStorage` session).
5. **Persistence & future Cloud Sync seam**
   - State is persisted in `localStorage` under key `human-archive-pixel-2` with JSON export/import/reset.
   - **Planned extension seam**: `verifyGroupAdminPass` and `storeSave()`/`load()` are the primary boundaries where the upcoming account system and cloud-sync layer will attach (governed by an Approved spec in `docs/specs/`).

## Conventions

- New behavior goes on documented extension points; a decision record is required when a core-flow change chooses among meaningful alternatives.
- Explicit > implicit at boundaries: defaulting is an explicit step in the owning implementation, never a hidden fallback.
- Registrations are effects: every contribution goes through the owning registry and returns a disposer.
- Opaque cross-boundary identifiers are branded types, never bare strings.

## Change procedure

1. Trace the current owners of the flow you change.
2. For a risk-boundary change, obtain an Approved spec in [docs/specs/](../docs/specs/).
3. Record durable design choices in [docs/decisions/](../docs/decisions/) when genuine alternatives exist.
4. Update this document and the owning module docs in the same change.
5. Run the gates; add the smallest sufficient evidence for the behavior and risk, not tests for line count.
