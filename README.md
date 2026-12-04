<a id="readme-top"></a>

<div align="right">
<strong>English</strong> | <a href="README.zh-CN.md">简体中文</a>
</div>

<div align="center">

<h1>1 in 100 Billion · 1000亿分之一</h1>

<p><strong>An offline-first card-drawing web game across all of human history — enhanced with 10-pull ceremonies, fuzzy binder search, a custom Group Limited Pack, and a modular Vite + React + TypeScript architecture</strong><br />
<sub>Draw one person from every human who ever lived, or summon your own friends as collectible pixel-art cards</sub></p>

<p>
<a href="https://github.com/WALKERKILLER/100bcards/stargazers"><img height="22" src="https://m3-markdown-badges.vercel.app/stars/3/3/WALKERKILLER/100bcards" alt="Stars" /></a>
&nbsp;
<a href="https://react.dev"><img height="22" src="https://ziadoua.github.io/m3-Markdown-Badges/badges/React/react3.svg" alt="React" /></a>
&nbsp;
<a href="https://www.typescriptlang.org"><img height="22" src="https://ziadoua.github.io/m3-Markdown-Badges/badges/TypeScript/typescript3.svg" alt="TypeScript" /></a>
&nbsp;
<a href="https://developer.mozilla.org/en-US/docs/Web/HTML"><img height="22" src="https://ziadoua.github.io/m3-Markdown-Badges/badges/HTML/html3.svg" alt="HTML" /></a>
&nbsp;
<a href="https://developer.mozilla.org/en-US/docs/Web/CSS"><img height="22" src="https://ziadoua.github.io/m3-Markdown-Badges/badges/CSS/css3.svg" alt="CSS" /></a>
&nbsp;
<a href="https://nodejs.org"><img height="22" src="https://ziadoua.github.io/m3-Markdown-Badges/badges/NodeJS/nodejs3.svg" alt="Node.js" /></a>
&nbsp;
<a href="LICENSE"><img height="22" src="https://ziadoua.github.io/m3-Markdown-Badges/badges/LicenceMIT/licencemit3.svg" alt="MIT" /></a>
</p>

<a href="assets/preview.png">
<img src="assets/preview.png" alt="1 in 100 Billion Preview" width="92%" />
</a>

<p>
<sub><em>Read the <a href="docs/architecture.md">Architecture</a> · View <a href="docs/decisions/README.md">Decisions</a> · Check <a href="docs/testing.md">Testing</a> · <a href="CONTRIBUTING.md">Contributing</a> · Upstream <a href="https://github.com/eric-thy/100bcards">eric-thy/100bcards</a></em></sub>
</p>
<br />

</div>

> **Edition & architecture note**: This repository ships our enhanced **multi-draw edition directly at the root route (`/`)** — no `/multi` subpath needed. The frontend has been modernized from a monolithic single HTML file into a **Vite 6 + TypeScript 5 + React 19 + Zustand + Vitest** modular codebase ([ADR-0005](docs/decisions/0005-vite-react-typescript-modular-architecture.md)), while compiling to a purely static `dist/` bundle (`base: './'`) that still runs 100% locally in the browser and is governed by [`repo-seed`](https://github.com/EricSanchezok/repo-seed) for upcoming **user accounts and cloud sync**.

## Highlights

- **Modular Frontend & Fast Static Caching**: Built with **Vite 6 + TypeScript 5 + React 19 + Zustand + Vitest**, splitting external `.woff` fonts, domain CSS modules, immutable historical/i18n chunks, pure unit-tested domain logic (`src/core/`), and the 60fps WebGL/Canvas/Audio engine (`src/engine/`).
- **Gacha-grade Single & 10-Pull Experience**: Redesigned archive-ticket pack stock counter, dual pull controls (`Single` / `10-Pull`), a 3-act fullscreen opening ceremony with rarity color-shift suspense, responsive `5×2` desktop / `2×5` mobile 3D card-flip reveal grids, and a **viewport-sticky bottom action bar** on mobile so `Home` and `10-Pull Again` stay within thumb reach without scrolling.
- **Group Limited Pack (`群友限定包`)**:
  - Custom starry indigo-gold 3D WebGL booster pack artwork and an elevated collector's showcase banner in the Market displaying the live card pool size (`包内 N 张`).
  - Consent-gated **20-question psychometric survey** (keeping all scoring dimensions, weights, and calibration rules strictly hidden from the UI) that generates unique stats, exclusive group talents, and balanced rarities.
  - **Pixel Avatar Studio**: turn a QQ avatar (or local image) into an animated pixel scene, or build a character from scratch with hairstyles, outfits, accessories, props, scenes, and skies — plus optional **Birthday**, **MBTI**, and **"Current Wish"** fields (omitting lifespan fields for friend cards).
  - **Anime-gacha Summon Ceremony**: upon finishing the survey, a fullscreen celestial summon animation with falling starlight, rarity color-shift, and light-blade reveal presents your interactive 3D card immediately (with replay and skip controls).
  - **Role-gated Admin Console**: ordinary participants see a clean, distraction-free survey view; roster management (search, card preview, JSON pool export/import, removal, wipe, passphrase change) is isolated behind an admin passphrase gate ready to upgrade into server-backed account RBAC.
- **Fast Fuzzy Binder Search**: Memory-cached normalized index with idle warmup, Unicode NFKD / full-width / Simplified–Traditional CJK normalization, 4-tier matching (exact/prefix, substring, subsequence, bounded Damerau–Levenshtein), multi-token `AND`, exact rarity filters (`N`/`R`/`SR`/`SSR`/`UR`), match highlighting, and IME composition guards.
- **Balanced Rotating Market**: Restores the original 3-column 6-slot rotating shelf and 5-minute basic-pack cadence while shortening the shelf reset interval to **3 minutes**; `群友限定包` shares the exact same `gold`-tier shelf probability and level-milestone free-claim progression as `黄金名人包`.
- **Offline Play & Save Portability**: Supports 17 UI languages and full JSON save export/import/reset (`localStorage` key `human-archive-pixel-2`), with full backward compatibility for existing saves.

## Quick Start

Requires Node.js >= 20 and `pnpm`.

```bash
git clone https://github.com/WALKERKILLER/100bcards.git
cd 100bcards

pnpm install

# Start Vite dev server with HMR at http://127.0.0.1:8080/
pnpm dev

# Or build the self-contained static bundle into dist/ and preview
pnpm build
pnpm preview
```

> **Local admin preview**: inside the Group Limited Pack page (`群友问卷`), click **管理员** in the top-right corner to unlock the roster management console. The default local preview passphrase is `100b-admin` (changeable in the admin console; will transition to server authentication once the account & cloud-sync milestone lands).

## Directory Structure

```text
100bcards/
├── index.html                  # Minimal Vite HTML entry point
├── package.json                # pnpm scripts & dependencies (Vite 6, React 19, TS 5, Zustand 5, Vitest)
├── vite.config.ts              # Static relative build (base: './') & chunk splitting
├── public/                     # Static companion pages (privacy/terms/contact/site.css/.nojekyll)
├── src/
│   ├── main.tsx                # React 19 bootstrap & modular CSS imports
│   ├── App.tsx                 # App shell wiring Zustand & engine lifecycle
│   ├── assets/fonts/           # Externalized Archive WOFF fonts
│   ├── styles/                 # 5 domain-scoped CSS stylesheets
│   ├── components/             # React 19 shell & ceremony overlays
│   ├── stores/                 # Zustand reactive store (cloud-sync seam)
│   ├── core/                   # Pure TypeScript rules + colocated Vitest unit tests (__tests__/)
│   ├── data/                   # Code-split historical, i18n, and questionnaire datasets
│   └── engine/                 # Imperative WebGL / Canvas / Web Audio runtime
├── assets/                     # Repository preview media
├── questionnaire/              # Psychometric design reference for the Group Limited Pack
├── .agents/skills/             # Resident agent skills (repo-review, repo-decisions, repo-governance)
├── .github/                    # CI workflow, issue & PR templates
├── .repo-seed/                 # repo-seed governance manifest & upgrade strategy
├── docs/                       # Architecture, development, testing, MADR decisions, specs, postmortems
└── scripts/                    # repo-seed governance gates + verify-app.mjs
```

See [docs/architecture.md](docs/architecture.md) for the full module map and planned cloud-sync seams.

## Governance & Agent Development

This repository follows the [`repo-seed`](https://github.com/EricSanchezok/repo-seed) agent-native governance standard:

- [AGENTS.md](AGENTS.md) (mirrored by [CLAUDE.md](CLAUDE.md)) is the authoritative instruction router for both human contributors and AI agents.
- Durable architectural choices live in [docs/decisions/](docs/decisions/README.md) (MADR), and risk-boundary changes (such as upcoming accounts & cloud sync) start from an approved contract in [docs/specs/](docs/specs/README.md).
- Run the full verification pipeline before every commit:

```bash
pnpm verify
```

## Credits & Acknowledgements

This project would not exist without the work of the original creator and the upstream open-source community:

- **Original Game Creator & Artwork**: [**100bcards.com**](https://100bcards.com/) by **Shenhu Xiaode** — creator of the *1 in 100 Billion* game concept, historical profiles, copy, and visual identity.
- **Upstream Offline Web Codebase**: [**eric-thy/100bcards**](https://github.com/eric-thy/100bcards) by **eric-thy** — the MIT-licensed single-file offline web implementation that this fork builds upon.
- **Governance Standard**: [**EricSanchezok/repo-seed**](https://github.com/EricSanchezok/repo-seed) — agent-native repository governance framework.

## License & Disclaimer

- **Code**: All repository code, scripts, and modifications are licensed under the [MIT License](LICENSE) (`Copyright (c) 2026 WALKERKILLER` and upstream `Copyright (c) 2026 eric-thy`).
- **Original Game Content & Artwork**: Game content, historical profiles, copy, and card artwork originate from [100bcards.com](https://100bcards.com/) (Shenhu Xiaode) and remain the property of the original author. They are **not** covered by the MIT License; this repository is strictly for personal learning, community fun, and non-commercial showcase.
- **Disclaimer**: Profiles, attributes, psychometric survey scores, and rarities are generated for entertainment only and do not represent factual historical citations or psychological assessments. Do not use this project for commercial purposes.

---

<div align="right">
<a href="#readme-top">↑ Back to top</a>
</div>
