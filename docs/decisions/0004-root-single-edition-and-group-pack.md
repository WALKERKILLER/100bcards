# 0004. Root single-edition routing and Group Limited Pack architecture

## Status

Accepted
Class: architecture

## Context and Problem Statement

The upstream repository (`eric-thy/100bcards`) shipped three parallel HTML copies (`/index.html`, `/original/index.html`, and `/multi/index.html`). Maintaining three divergent copies increases merge friction, duplicates a ~7.5 MB single-file bundle three times in Git history, and complicates upcoming account and cloud-sync work. Meanwhile, the community edition adds a psychometric **Group Limited Pack (`群友限定包`)** with an anime-gacha summon ceremony and an admin roster management console that must not be exposed to ordinary participants.

## Decision Drivers

- Serve the enhanced multi-draw edition directly at `/` with zero `/multi` path indirection.
- Keep Git history and repository size lean by shipping one authoritative `index.html`.
- Preserve the original market economy (rotating 6-slot shelf + level milestones) while tuning the shelf reset interval to 3 minutes for smoother multi-draw pacing.
- Align `群友限定包` refresh probability and milestone rules with `黄金名人包` (`shelf: 'gold'`, independent `groupClaimLevel`).
- Isolate roster management controls behind an explicit admin gate (`verifyGroupAdminPass`) designed to swap cleanly into future server-backed account RBAC and cloud sync.

## Considered Options

1. Keep three parallel editions (`/`, `/original/`, `/multi/`) matching upstream layout.
2. Promote the enhanced multi-draw edition to the repository root (`/index.html`) as the sole shipped edition, retaining the bottom single/multi toggle (`#multiSwitch`) for players who prefer single-draw mode.

## Decision Outcome

Chosen option: **Option 2 — Root single-edition routing (`/index.html`)**.

All product development targets the single root `index.html`, accompanied by static companion pages (`privacy.html`, `terms.html`, `contact.html`, `site.css`) and `.nojekyll` for direct GitHub Pages hosting. The Group Limited Pack lives natively inside `index.html` with `PACK_KINDS.group.shelf = 'gold'`, a consent-gated 20-question survey without exposed scoring cues, a fullscreen gacha summon ceremony (`#groupSummon`), and a passphrase-gated admin workspace (`isGroupAdmin` / `verifyGroupAdminPass`).

## Pros and Cons of the Options

### Option 1: Keep three parallel editions

- Good, because upstream URLs (`/original/`, `/multi/`) remain unchanged.
- Bad, because every feature (fuzzy binder search, 10-pull ceremony, Group Limited Pack, future cloud sync) must be duplicated or diverged across three ~7.5 MB HTML files.

### Option 2: Root single-edition routing

- Good, because one authoritative `index.html` eliminates duplication and keeps `/` clean for static hosting and future backend integration.
- Good, because `#multiSwitch` still lets any player toggle single-draw mode without switching routes.
- Bad, because legacy `/original/` and `/multi/` URLs are intentionally dropped in this fork.

## Links

- Upstream offline web build: [eric-thy/100bcards](https://github.com/eric-thy/100bcards)
- Original game concept and artwork: [100bcards.com](https://100bcards.com/) (Shenhu Xiaode)
- Architecture overview: [docs/architecture.md](../architecture.md)
