# 0006. Prefer a self-hosted SQLite backend with revisioned synchronization

## Status

Accepted
Class: architecture

## Context and Problem Statement

The owner has an approximately 2-vCPU, 2-GB server and wants optional accounts, cross-device progress, and live group-card updates. The deployment target favors one small application service and local storage over a separately billed managed backend. This decision does not establish measured capacity or authorize deployment. Official documentation was checked on 2026-12-04.

The [runtime persistence boundary](../../src/engine/bootstrap-game.js) combines player progress with raw group questionnaires in `human-archive-pixel-2`. [Shell snapshots](../../src/stores/useAppStore.ts) do not contain a complete save, and [browser admin flags](../../src/core/admin-auth.ts) cannot authorize server writes. [Group scoring](../../src/core/group-psychometrics.ts) depends on the published population, so publication can update several members' attributes and rarity at once.

## Decision Drivers

- Use the existing server without adding a database daemon, broker, or multiple application services.
- Keep local gameplay independent of network availability while protecting remote ownership and administrator actions.
- Propagate published group-card changes into market counts, binder views, and card details.
- Preserve personal progress during offline divergence, retries, browser crashes, and account switching.
- Keep transactions short, notifications recoverable, and backup/restore practical on the stated hardware.
- Reuse TypeScript domain rules and an established authentication library.

## Considered Options

1. One Node.js/Hono service, Better Auth, `better-sqlite3`, and SSE for server-to-browser invalidation.
2. A self-hosted TypeScript service with PostgreSQL and the same application sync protocol.
3. Managed Supabase Auth/PostgreSQL, or Cloudflare Workers/D1 with integrated authentication.
4. PocketBase as an integrated SQLite/auth/realtime backend.
5. WebSockets, periodic polling, or a general replication/CRDT engine instead of SSE plus explicit HTTP writes.

## Decision Outcome

Chosen: **Option 1**, with representative target-host load and restore validation required before rollout. Deploy the existing static frontend and one backend behind the same HTTPS origin. Node.js uses a supported LTS release; Hono owns HTTP/SSE routing; Better Auth owns login and sessions; `better-sqlite3` owns SQLite access. Server dependencies are pinned in [package.json](../../package.json), including Hono 4.13.23, Better Auth 1.7.29, and better-sqlite3 13.2.0 (bundled SQLite 3.54.1).

The [behavior contract](../specs/0002-accounts-and-cloud-sync.md) owns user-visible account, conflict, privacy, and live-card semantics. The [self-hosted architecture contract](../specs/0003-self-hosted-sync-architecture.md) owns component boundaries, storage, HTTP/SSE protocols, operational constraints, and capacity validation.

### Database and service shape

Use one application process and one SQLite file on local persistent storage. WAL permits concurrent readers and a writer, but writes remain serialized. Short conditional-update transactions are a suitable starting point for this workload; the CPU/RAM specification alone does not establish throughput. Keep `SQLITE_BUSY` handling, payload limits, and load testing in the design.

Use `journal_mode=WAL`, `synchronous=FULL`, foreign keys, a bounded busy timeout, and prepared statements. FULL is chosen to avoid acknowledging cloud progress that SQLite may discard after a power loss with NORMAL; actual durability still depends on functioning storage and filesystem synchronization. Do not place the database on a network filesystem or hold a read transaction for an SSE connection.

Use the driver's online-backup API and test restores. Deploy a patched SQLite engine: the official WAL-reset fix is present in 3.51.3 and later, with specified backports. Verify the engine bundled with the application driver rather than infer it from the host's SQLite shell.

The service uses no Redis, message broker, ORM, per-user database, or application cluster. Checked-in SQL migrations and the auth library's generated schema are sufficient initially. Build release artifacts in CI for the server's runtime/architecture rather than assuming the 2-GB host can also absorb build-time memory spikes.

### Synchronization model

Personal progress uses complete validated snapshots and per-account revisions. HTTP writes compare the expected revision; stale histories require explicit recovery. Notifications do not merge progress, and cloud storage does not certify client-side draws.

Shared cards use stable identity and a global published pool revision. The renderer resolves collected identities against the newest published projection, while an active reveal finishes against its captured display state. This supports live updates without reshuffling identities or re-awarding historical achievements.

Users own their card source and can edit individual questionnaire answers or redesign appearance. An explicit save publishes a validated complete candidate automatically; private draft autosave is separate from publication. The owner requires no administrator review. A stable server-owned scoring seed decouples cosmetic edits from deterministic perturbations; retakes update the same identity rather than creating new cards. The behavior contract owns these rules and their migration evidence.

SSE is an invalidation channel. HTTP remains the only mutation path. A bounded SQLite event log, written in the same transaction as the associated change, supports reconnect/replay and closes the database-commit/notification gap. This event log is not an authoritative history of every draw or a general event-sourcing system.

### Authentication and ownership

Better Auth documents direct SQLite integration and Hono integration. Use same-origin secure HttpOnly cookie sessions, session checks on server requests, and explicit server-owned roles. Disable session cookie caching for this first deployment; role changes and logout must not rely on stale browser authority.

Invitation registration and account-name/password login fit the owner's closed-group access requirement without adding an email-delivery dependency. The application registers credential users and redeems invitations in one SQLite transaction, hashing passwords first through Better Auth's crypto API. Private adapter aliases satisfy the library's email field without collecting contact addresses. General library signup/reset HTTP routes stay closed, so they cannot bypass invitations or CAPTCHA. This gives up email verification and password recovery; [the invitation contract](../specs/0004-invitation-accounts-and-openapi.md) owns those boundaries.

Initial administrator assignment is an owner-operated server action, never an automatic privilege granted to the first registrant. A session administrator can batch invitations and issue revocable API credentials limited to invitation management. Publication of a user's own card requires ownership, not an admin role. Custom mutations enforce explicit origin/CSRF protections. IP tracking stays disabled; application-owned durable HMAC account/browser-binding/global budgets and bounded password-work concurrency protect authentication.

Runtime requests and OpenAPI share Zod route schemas. Generated TypeScript operations and a drift check keep the API contract reproducible without a second handwritten endpoint catalog. Game-save payload fields remain versioned game-owned JSON validated by the domain layer.

### Upgrade triggers

Revisit PostgreSQL if measured write-lock contention persists after shortening transactions, if multiple application hosts become necessary, or if backup/restore objectives outgrow the single-file deployment. Revisit WebSockets if the product adds sustained bidirectional interaction. Neither change is justified solely by the word "realtime."

## Pros and Cons of the Options

### Option 1: Node.js/Hono + Better Auth + SQLite + SSE

- Good: uses the existing server, one language, a documented auth integration, and no separate database daemon.
- Good: explicit conditional writes and committed invalidations match infrequent save writes and shared-card publication.
- Bad: a single host is an availability boundary; backups, credential distribution, updates, and restore remain maintainer responsibilities.
- Bad: synchronous driver work and roster recomputation can block the event loop if inputs or transactions are unbounded.
- Tradeoff: operational simplicity takes precedence over horizontal scale; capacity must be measured.

### Option 2: Self-hosted PostgreSQL

- Good: better suited when concurrent writers or multiple application hosts become requirements.
- Bad: adds a service and operational surface before the current workload demonstrates that need.
- Tradeoff: keep schema and application contracts explicit so migration remains possible; do not build a database-neutral abstraction in advance.

### Option 3: Managed backend

- Good: offloads part of authentication, database operations, and availability management.
- Bad: external service cost and deployment dependencies add less value when an existing server is an explicit preference.
- Tradeoff: remains an alternative if maintaining the self-hosted service becomes the dominant cost.

### Option 4: PocketBase

- Good: bundles SQLite, authentication, and realtime subscriptions in one executable.
- Bad: the current official documentation cautions about production-critical use before version 1.0 and manual migration work; custom scoring and publication transactions still need extensions.
- Tradeoff: attractive for a prototype, but provides less control over the already-required save and pool publication contracts.

### Option 5: Other realtime/sync transports

- WebSockets support bidirectional channels but do not supply authorization, revision checks, persistence, or reconnect reconciliation.
- Polling can recover correctness with version checks but adds recurring requests and bounded staleness; a conditional refresh can be a degraded fallback.
- CRDTs/general replication add data modeling work and do not define valid merges for consumed inventory and pity.
- SSE fits one-way invalidation and reconnect cursors while retaining ordinary HTTP mutation semantics.

## Links

- [Account and live-card behavior](../specs/0002-accounts-and-cloud-sync.md); [self-hosted architecture](../specs/0003-self-hosted-sync-architecture.md); [current frontend architecture](../architecture.md).
- [SQLite suitable workloads](https://www.sqlite.org/whentouse.html), [WAL concurrency and WAL-reset fix](https://www.sqlite.org/wal.html), and [isolation](https://www.sqlite.org/isolation.html).
- [SQLite durability settings](https://www.sqlite.org/pragma.html#pragma_synchronous) and [online backups](https://www.sqlite.org/backup.html).
- [Better Auth SQLite driver integration](https://better-auth.com/docs/adapters/sqlite), [Hono integration](https://better-auth.com/docs/integrations/hono), and [password authentication, credential storage, and hashing](https://better-auth.com/docs/authentication/email-password).
- [Hono Zod OpenAPI route validation](https://hono.dev/examples/zod-openapi) and [OpenAPI TypeScript generation](https://openapi-ts.dev/node).
- [Better Auth rate limiting and disabled IP tracking](https://better-auth.com/docs/concepts/rate-limit).
- [Better Auth sessions and cache revocation](https://better-auth.com/docs/concepts/session-management) and [security boundaries](https://better-auth.com/docs/reference/security).
- [Hono on Node.js](https://hono.dev/docs/getting-started/nodejs) and [SSE streaming](https://hono.dev/docs/helpers/streaming).
- [EventSource reconnect/event semantics](https://html.spec.whatwg.org/multipage/server-sent-events.html) and [Nginx buffering controls](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_buffering).
- [better-sqlite3 transactions and backup API](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md).
- [PocketBase production caveat](https://pocketbase.io/docs/).
