# Development

English is the working language of this repository. This document covers contributor setup, daily workflow, and the commands that matter. Commands live in the root [AGENTS.md](../AGENTS.md); durable decision rationale lives in [docs/decisions](../docs/decisions/).

## Prerequisites

- Git
- Node.js >= 22.13.0 and the pnpm version pinned in [package.json](../package.json); use a supported Node LTS release for deployment.

## Daily workflow

1. Install dependencies:
   ```sh
   pnpm install --frozen-lockfile
   ```
2. Start the local Vite dev server (HMR at `http://127.0.0.1:8080/`):
   ```sh
   pnpm dev
   ```
3. Make the change; update the applicable spec, durable decisions, docs, and the smallest sufficient behavior evidence in the same change.
4. Run the full verification pipeline before committing:
   ```sh
   pnpm verify
   ```
   This runs governance, generated API drift checks, domain/backend/protocol tests, both TypeScript checks, frontend/backend builds, bundle contracts, and the built-server smoke check. Run `pnpm verify:full` when changing accounts, persistence, catalogs, or gameplay: it also exercises standalone and two-device cloud browser flows.
5. Commit with a message that states the why; include a decision record reference when one changed.

## Account development

The default `pnpm dev` session is standalone. For cloud UI, set `VITE_CLOUD_ENABLED=true` when starting Vite; its `/api` proxy targets the localhost backend on port 8787. Provide the backend configuration described in [deployment](deployment.md), run `pnpm db:migrate`, then `pnpm dev:server` in another terminal. `APP_ORIGIN` must match the actual browser origin, including its port.

There is no development login bypass. Initialize invitations and administrator roles through the operator commands in [deployment](deployment.md). `pnpm test:cloud` uses synthetic CAPTCHA answers while keeping real registration/password sessions, SQLite, HTTP, SSE, and two browser profiles. It requires no production data or SMTP service.

API schema changes run `pnpm api:generate` and retain both generated artifacts. See [API reference](api/README.md) for their ownership and drift-check contract.

## Source attribution

When an implementation is materially derived from a paper, article, community post, benchmark, research report, or copied/adapted code, preserve that provenance at the closest stable repository location:

- For a local algorithm, formula, constant, workaround, or behavior, add a nearby `Source:` comment with a descriptive title, a stable URL or DOI, and what the implementation derived from it.
- For a cross-cutting design, link the implementation entry point to the owning decision record and list the external sources in that record's `## Links` section.
- For generated, vendored, copied, or adapted material, retain the source header or metadata and satisfy the applicable copyright, license, and NOTICE requirements; a citation does not replace license compliance.
- For mutable community pages, include the relevant version or section and an access date when it helps future readers recover the cited evidence.

Routine language idioms and standard-library usage do not need citations. A pull request, issue, prompt, or chat transcript may supplement repository provenance but is never its only home because it can become detached from the implementation.

Example:

```text
// Source: "Exponential Backoff and Jitter" — https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/
// Derived: full jitter prevents synchronized retries.
```

## Working tree

Seeded governance files (AGENTS.md, CLAUDE.md, docs/, scripts/, .agents/skills/, .github/, CONTRIBUTING.md, LICENSE, .editorconfig, .gitattributes, .repo-seed/) are owned by the repo-seed skill's manifest. Hand-edit them only with intent; the manifest records their hash and the update mode preserves your edits.

## Editing docs

Follow [docs/AGENTS.md](AGENTS.md): one home per fact, tutorials vs references, hygiene checklist.
