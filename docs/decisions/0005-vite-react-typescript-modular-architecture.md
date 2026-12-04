# 0005. Adopt Vite + TypeScript + React 19 modular frontend architecture

## Status

Accepted
Class: architecture

## Context and Problem Statement

The root single-file `index.html` grew to ~17,020 lines (~7.5 MB UTF-8), bundling 1.59 MB of base64 fonts, ~1.89 MB of static historical/i18n data tables, 163 KB of global CSS, and an imperative IIFE mixing WebGL/Canvas graphics with DOM string-concatenation UI. Continuing to build an upcoming account system and cloud-sync layer inside a monolithic HTML file creates high coupling, TDZ boot regressions, poor HTTP caching, and untestable domain logic.

## Decision Drivers

- Separate static assets (binary WOFF fonts, historical tables, 17-language i18n) from application logic for browser caching and readable diffs.
- Move pure domain logic (fuzzy binder search, psychometric Group Limited Pack scoring, 3-minute rotating market rules, admin auth boundary) into typed, unit-testable TypeScript modules.
- Preserve the high-performance imperative WebGL 3D pack, Canvas pixel portrait, particle, and Web Audio engines without forcing graphics loops through a Virtual DOM.
- Adopt a modern React 19 + TypeScript + Zustand UI foundation ready for upcoming account authentication and cloud-sync UI, incorporating Modern Web Guidance patterns (`closedby="any"` dialog light-dismiss with fallback, `font-size-adjust: from-font`, below-the-fold `content-visibility: auto`, and offscreen canvas pausing).
- Keep static deployment trivial (`dist/` works at `/` and subpath static hosts such as GitHub Pages via `base: './'`).

## Considered Options

1. Keep the monolithic single-file `index.html`.
2. Migrate to **Vite + TypeScript + React 19 + Zustand**, splitting static assets, pure core modules (`src/core/`), data chunks (`src/data/`), modular stylesheets (`src/styles/`), imperative graphics runtime (`src/engine/`), and React UI shell (`src/components/`).
3. Migrate to Vite + TypeScript + Vue 3 + Pinia.

## Decision Outcome

Chosen option: **Option 2 — Vite + TypeScript + React 19 + Zustand**.

This keeps the graphics and audio engines fast and faithful in `src/engine/`, makes core game rules directly testable via Vitest in `src/core/`, extracts ~1.6 MB of fonts to `public/fonts/` and static tables to code-split `src/data/` chunks, and establishes a typed React 19 + Zustand UI shell ready for the upcoming account and cloud-sync milestone.

## Pros and Cons of the Options

### Option 1: Keep monolithic `index.html`

- Good, because no build step is required.
- Bad, because every one-line UI edit invalidates a 7.5 MB payload, core algorithms cannot be unit-tested in isolation, and async account/cloud-sync UI state becomes brittle under manual `innerHTML` rendering.

### Option 2: Vite + TypeScript + React 19 + Zustand

- Good, because strict TypeScript + Vitest + React 19 + Zustand provides strong typing, clean component/store seams for accounts & cloud sync, and wide ecosystem tooling.
- Good, because imperative WebGL/Canvas engines remain isolated in `src/engine/` rather than rewritten into VDOM.
- Bad, because building requires Node.js >= 18 and `pnpm` (already present in local dev and GitHub Actions CI).

### Option 3: Vite + TypeScript + Vue 3 + Pinia

- Good, because SFC templates and scoped CSS resemble hand-written HTML/CSS.
- Bad, because the React + TypeScript + Zustand ecosystem aligns more directly with common full-stack TypeScript cloud-sync stacks and agent tooling.

## Links

- Prior architecture decision: [0004](0004-root-single-edition-and-group-pack.md)
- Migration contract: [0001-modular-frontend-architecture.md](../specs/0001-modular-frontend-architecture.md)
- Architecture overview: [docs/architecture.md](../architecture.md)
