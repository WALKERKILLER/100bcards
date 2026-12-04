---
name: repo-review
description: Use when reviewing a pull request or a change in this repository — orients the reviewer to this repository's standards (AGENTS.md conventions, decision log, gates) and the review-specific checks that code alone cannot show
---

# Reviewing a change in this repository

Read the diff, the owning docs, the decision log, and enough surrounding code to understand the design before judging it. **Blocking requirements** are hard: a violation blocks the change. **Manual checks** rank remaining risk by this project's real failure modes — apply the ones the change touches, not every one, to every change.

## Sources of truth

- [AGENTS.md](../../../AGENTS.md): standing repository rules.
- [docs/AGENTS.md](../../../docs/AGENTS.md): documentation placement and prose discipline.
- [docs/decisions/](../../../docs/decisions/): durable design rationale. Disagreement with a decision record is a design discussion, not an automatic veto.
- [docs/specs/](../../../docs/specs/): risk-triggered change contracts.
- [docs/testing.md](../../../docs/testing.md): risk-to-layer selection, test topology, evidence rules, and maintenance budget.
- [docs/architecture.md](../../../docs/architecture.md): the module map and seams.

## Blocking requirements

### Universal (applies to any repository)

1. **New prose receives semantic review.** Critically review every added or changed Markdown passage, JSDoc, comment, prompt, description, diagnostic, and visible string. Verify required coverage, accuracy, placement, and editorial quality against the owning code or behavior; automated checks do not establish those properties.
2. **Docs match the code.** Config, defaults, errors, wire fields, events, and public behavior update the owning docs and JSDoc in the same diff.
3. **Contracts and decisions use the right artifact.** A risk-boundary change has an Approved spec; a durable choice with real alternatives has a decision record. Do not demand an ADR as a change log.
4. **Tests provide minimum sufficient behavior evidence.** Name the meaningful regression each changed test prevents and place its primary evidence at the lowest sufficiently real boundary. A fix links an existing deterministic reproduction or adds a regression test that fails before the fix and passes afterward; redundant coverage or implementation-only assertions do not satisfy this requirement.
5. **External-source provenance is retained.** If implementation is materially derived from a paper, article, community post, benchmark, research report, or copied/adapted code, cite it at the closest stable code location or link that location to a decision record whose `## Links` cites the source. A pull request, issue, prompt, or chat-only citation does not count; copied or adapted material also preserves applicable license and NOTICE requirements.

### Project-specific (instantiated at seed time from this project's own rules)

1. **No leaked psychometric subtext in frontend UI.** Survey questions and options rendered to users must never expose scoring dimensions, point values, calibration/anti-cheat formulas, or rarity thresholds.
2. **Static root-path bundle integrity.** `pnpm build` must emit a self-contained static bundle in `dist/` using `base: './'` (directly servable at `/` or any subpath with no `/multi` path assumptions) and zero leaked third-party runtime beacons.
3. **Clean module seams & no undeclared runtime globals.** Pure logic belongs in `src/core/` with Vitest coverage; code-split data modules (`src/data/*.js`) must receive any runtime dependencies explicitly rather than relying on implicit outer scope or TDZ ordering.
4. **Ownership boundary for Group Limited Pack.** Standalone roster administration stays behind `isGroupAdmin()` / `verifyGroupAdminPass()`. Cloud users edit/publish/withdraw only their own card through verified server sessions, with no review queue. Local passphrases never authorize cloud access; public projections exclude answers, email, QQ sources, and private scoring inputs.
5. **Upstream provenance & license preservation.** Retain MIT attribution to `eric-thy/100bcards` and non-commercial original creator credit to `100bcards.com` (Shenhu Xiaode).

## Manual checks

### Project-specific (instantiated at seed time from this project's stack and known failure modes)

- **Responsive layout & sticky actions:** verify both desktop (`1280×860`, 5×2 10-pull grid) and mobile (`430×900`, 2×5 10-pull grid with sticky `.multi-actions` pinned flush to the viewport bottom without obscuring the last card row).
- **Save schema compatibility (`human-archive-pixel-2`):** verify reloads preserve `groupRoster`, `groupClaimLevel`, `goldClaimLevel`, `packs`, and JSON save export/import round-trips without losing existing player progress.
- **WebGL & Canvas lifecycle:** confirm `unmountMiniPack` runs before replacing market/tray DOM nodes so WebGL contexts do not leak across repeated re-renders.
- **Market fairness & cadence:** confirm `SHELF_INTERVAL` (3 min), `BASE_CD` (5 min), and equal `gold` shelf probability + level-milestone unlock cadence between `goldFamous:1` and `group:1`.

### Universal fallbacks (apply where the project has no specific rule)

- **Intent and interface contracts:** trace both sides of every changed interface. Confirm the implementation matches the change and any decision record, including errors, cancellation, ownership, and disposal.
- **Lifecycle and concurrency:** for async setup, callbacks, processes, or teardown, check races before publication, cancellation during awaits, independent error reporting, and complete cleanup.
- **Human readability:** read changed code from its entry point downward. The primary path stays understandable without opening every helper. Challenge abstractions that only forward or rename, mixed abstraction levels, misleading or generic names, new synonyms for existing concepts, and logic outside its owning boundary. Block when these make behavior unreliable to infer, hide effects or cost, or violate established vocabulary or boundaries; otherwise report subjective polish as advisory. Line counts, parameter counts, duplication, and complexity scores are signals, not verdicts.
- **Scope and necessity:** map each abstraction, option, defensive copy, and compatibility path to its current contract and consumer. Challenge unrelated features and speculative generality.
- **Bounds cover the final operation:** probe tiny and exact limits, oversized chunks, and multibyte text for byte limits.
- **Test value and boundary:** identify the contract each changed test owns, challenge duplicate evidence, and use the real shipped entry path whenever packaging, configuration, process setup, or wiring is part of the risk.
