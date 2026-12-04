# Self-hosted SQLite and Realtime Synchronization Architecture

Artifact-Version: 1
Status: Implemented

## Intent

Define a single-host architecture for accounts, personal save synchronization, and live group-card publication on the owner's approximately 2-vCPU/2-GB server. This reference contract owns technical composition and protocols. [Account and group-card behavior](0002-accounts-and-cloud-sync.md) owns product semantics; [decision 0006](../decisions/0006-self-hosted-sqlite-and-revisioned-sync.md) owns alternatives and official sources. The contract is implemented by the linked modules; operating procedures live in [deployment](../deployment.md).

The baseline is one application process, a local SQLite file, and the existing static frontend. This design neither promises high availability nor supplies a server-authoritative draw economy.

## Contract

### Composition and responsibilities

```mermaid
flowchart LR
  UI["React shell and game engine"] --> LOCAL["IndexedDB: account save and pending upload"]
  UI -->|"same-origin HTTP"| EDGE["HTTPS reverse proxy"]
  EDGE --> STATIC["Vite dist assets"]
  EDGE --> APP["One Node.js / Hono process"]
  APP --> AUTH["Better Auth sessions and roles"]
  APP --> DOMAIN["Save CAS and group publication"]
  AUTH --> DB[("Local SQLite: WAL")]
  DOMAIN --> DB
  DB --> EVENTS["Committed event dispatcher"]
  EVENTS -->|"SSE: revision changed"| UI
```

- The reverse proxy serves `dist/`, terminates HTTPS, and forwards `/api/` to the backend. One origin covers assets, cookies, HTTP mutations, and SSE. Keep the existing proxy when available.
- `server/` owns authentication configuration, HTTP authorization, database migrations/queries, group publication, and the committed event dispatcher. These are modules of one process, not separately deployed services.
- `src/sync/` owns account-partitioned local storage, HTTP access, the persistent pending upload, SSE cursor, and reconciliation. The controller exposes account/sync UI state; Zustand mirrors engine summaries rather than a second canonical save.
- Existing `src/core/` remains the owner of portable domain rules. Server scoring must reuse `computeGroupCardsPure` and extract its canonical dependency values from the runtime into the owning pure module; it must not duplicate formulas or import the DOM/WebGL engine.
- The engine continues to own rendering and local gameplay. A typed persistence/catalog boundary at `load()`, `storeSave()`, and `bootGame()` supplies complete saves and published card lookup. Shell summary callbacks are insufficient.
- The current engine disposer only stops its shell snapshot interval. Initial account switching therefore uses a controlled page reload after safely persisting the selected account partition; hot-swapping runtimes requires complete listener/animation/audio cleanup first.

### Data ownership and schema

Use one SQLite database with separate tables, prepared statements, foreign keys, and checked-in migrations. The auth library owns its generated user/session/account/verification tables. Application-owned records are:

- `user_roles`: server-assigned role membership; no signup-provided role is trusted.
- `user_accounts`, `invitations`, `admin_tokens`, and `captcha_challenges`: account aliases, single-use invitations, scoped administrator credentials, and expiring image challenges. [Invitation contract](0004-invitation-accounts-and-openapi.md) owns these authorization rules.
- `server_state`: timeline identity and committed pool revision. Rotate the timeline before serving a restored database. Ordinary restarts retain it.
- `player_saves`: one row per account, containing `generation`, `revision`, `schema_version`, `payload`, and server update time. Generation identifies a new save after an explicit reset.
- `mutation_receipts`: unique `(owner_id, operation, mutation_id)`, payload hash, committed result/revision, and expiry. Store receipts in the same transaction as the associated mutation.
- `group_members`: stable opaque identity, immutable numeric `uid`, unique owner, publication state, and `member_revision`. The same row holds private committed `source`, working `draft`, `draft_revision`, `base_revision`, consent/questionnaire version, and immutable deterministic scoring inputs. Source and draft remain separate fields without approval state or answer-history archives. Withdrawn members keep identity; account deletion clears private fields and owner while preserving the tombstone.
- `group_cards`: the latest published allowlisted render projection per member, including withdrawn-card tombstones. Raw answers and avatar source identifiers never enter this table.
- `sync_events`: increasing `seq`, event kind, account/public scope, resulting resource revision, and creation time. Payloads contain invalidation metadata, not saves, answers, email, session tokens, or private profiles.
- `admin_actions`: minimal operator/action/target/time records for role and invitation/credential operations, excluding request bodies and questionnaire data.
- `auth_budgets`: durable one-minute authentication counters keyed by a secret-derived account/browser-binding digest or a site-wide bucket; no raw IP, username, or cookie is stored in these counters.

The public projection is authoritative for shared-card display and draw eligibility. A personal save upload cannot change it. Card identity/tombstones are distinct from active draw candidates, so withdrawing a member cannot make an existing collection key fail validation.

Keep cloud-issued numeric rendering IDs disjoint from remapped local-only imports and the studio's reserved preview ID. IDs are never reused; exhaustion is an explicit error, not wraparound. Preserve scoring seeds independently of newly allocated rendering IDs. Legacy conversion remaps all card references, including favorites, pending/parked results, and per-card maps; identical nicknames never establish identity.

Local account snapshots and pending uploads commit atomically in IndexedDB. A clean save has an acknowledged cloud revision; a dirty save also records its local change sequence. Guest state and private legacy group data remain separate from the shared published catalog.

### HTTP boundary

The [generated OpenAPI reference](../api/README.md) owns the complete route/type catalog. The following synchronization routes are implemented in [the HTTP boundary](../../server/app.ts):

- `/api/auth/*` and `/api/admin/*`: invitation/password/CAPTCHA and scoped administrator operations follow [0004](0004-invitation-accounts-and-openapi.md). Unused raw auth-library endpoints are closed.
- `GET /api/bootstrap`: a consistent snapshot of session-safe identity/role data, server timeline, the account's save metadata, published pool metadata, and an event cursor. Read resource metadata and the cursor in one short database read transaction.
- `GET /api/save` and `PUT /api/save`: private complete snapshot read and conditional replacement. A PUT contains server timeline, generation, expected revision, mutation ID, schema version, and payload; the authenticated owner comes from the session.
- `GET /api/group-pool`: the latest full display-only catalog and pool revision, including known tombstones, with an ETag derived from both timeline and pool revision. This is public, account-independent data; private bootstrap/save/own-card routes are never publicly cached.
- `GET /api/me/group-card`: the session owner's published source/card, private draft, questionnaire version, member revision, and draft revision, or an explicit no-card result.
- `PATCH /api/me/group-card/draft`: create/save the owner's private draft with an expected draft revision and captured base member revision. Accept allowlisted profile/appearance fields and semantic `(questionId, optionValue)` changes. Omitted fields remain unchanged; explicit clears affect only permitted optional fields or draft answers. Persisted private changes emit an owner-scoped invalidation.
- `DELETE /api/me/group-card/draft`: discard the expected private draft revision back to the committed source, or an empty draft before first publication, without withdrawing the public card.
- `POST /api/me/group-card/preview`: compute a provisional result from the specified complete draft revision against the current published roster. Replace the owner's existing record during computation; do not count them twice. Return only the owner's preview and the versions used.
- `POST /api/me/group-card/publish`: validate ownership and atomically publish the captured draft/member revisions with a mutation ID. Successful normal-user publication immediately updates the pool; no admin route, approval token, or review flag participates.
- `POST /api/me/group-card/withdraw`: conditionally withdraw the owner's member identity, recompute the remaining published pool, and emit its tombstone. Keep that identity and its private editable source for a later explicit republication.
- `POST /api/save/reset`: revisioned save reset with a fresh generation, retaining account and group card.
- `POST /api/account/delete`: recently authenticated account deletion and public-card redaction.
- `GET /api/events`: one SSE stream for public pool changes plus, when authenticated, only the current account's private invalidations.

Synchronization mutations accept validated JSON with the expected server timeline and enforce allowed Origin/CSRF rules. Auth-route protections do not implicitly protect unrelated Hono routes. Enforce request size, JSON structure, answer ranges, field lengths, pixel dimensions/palette, known references, and per-account limits before domain writes; auth endpoints use durable account/browser-binding digest and global budgets while IP tracking is disabled. No endpoint accepts arbitrary SQL or a client-selected storage path.

Return 401 for missing/expired authentication, 403 for insufficient permission, 409 for revision/generation conflicts, 413 for oversized data, 422 for invalid domain data, and a retryable 503 for bounded database-busy failures. Errors preserve the last valid save and avoid echoing private input.

### Personal save protocol

1. Persist a local change before acknowledging local durability; schedule a coalesced complete-snapshot upload. Scheduling uses a 2-second idle debounce with a 10-second maximum wait while changes continue, with one upload in flight.
2. A short transaction first validates the server timeline, checks a receipt, then conditionally updates the current `(owner, generation, revision)`, increments revision, inserts the receipt, and inserts an account-scoped invalidation. Initial creation is conditional insertion, not an unconditional upsert.
3. Identical receipt retries return the committed result; reuse with a different payload is rejected. Retain receipts for seven days. An older uncertain request must reconcile against the remote generation/revision rather than assume it is new.
4. Reply only after commit. Other devices use the invalidation to fetch canonical state: a clean device applies it at a safe boundary; a dirty device retains both histories and follows the behavior contract's conflict flow.
5. Acknowledgements clear only the submitted local change sequence. Later edits remain dirty. Source-device labels are hints, never authorization or proof that a notification can be discarded.
6. Coordinate local mutations across tabs as well as upload leadership. An ownership fence makes a stale tab stop/reload before it can replace newer local progress. Account/session epochs invalidate late callbacks.
7. Save generation/tombstone state survives cloud reset; an old device cannot recreate a deleted generation. A server-timeline mismatch after restore preserves local progress and requires bootstrap/recovery before any rebase or write. The event channel is advisory: foreground/reconnect always revalidates canonical revisions even if no event arrived.

### Private draft protocol

1. Save the editor locally before scheduling cloud draft updates. Keep draft revision, base member revision, local change sequence, and any explicit pending publish intent in the account partition, separate from game inventory and the public catalog.
2. A draft PATCH changes only explicitly named fields/answers. Validate stable question/option IDs and their questionnaire version; unfinished answers may be missing in a draft but cannot pass publication validation. Existing zero-valued answers remain valid.
3. Enforce unique owner identity at initial creation, including simultaneous first-draft requests. Every private endpoint resolves its member from the session, not from a body-supplied owner. A published member's editing draft captures the member revision it started from.
4. A stale draft/member revision returns 409 and preserves both editor content and server state. Show the current cloud draft/source for comparison and explicit reapplication. A mere pool-revision change from another member does not require the user to redo their own edits.
5. On explicit publish, flush the candidate's pending draft changes, then capture draft/member revisions and mutation identity. Only that candidate is submitted. Acknowledgement never clears newer local edits. Cancelling an unsent offline intent prevents later automatic publication of the older snapshot.
6. Draft autosave/discard produces only an account-scoped `group-card.private.changed` invalidation. The public `pool.changed` event occurs only after a public source/projection/lifecycle change commits. Neither event contains answers or draft fields.

### Automatic publication and live views

1. Read the published roster, pool revision, owner's member revision, and captured draft revision. Build a candidate dataset replacing/inserting this one identity and compute affected projections outside the write transaction using the versioned scorer.
2. In a short write transaction, recheck server timeline, current session/ownership, draft/member/pool revisions, and mutation receipt. Commit the private source, member state/revision, all changed/tombstoned projections, new pool revision, receipt, and public/owner invalidations together. There is no pending-approval transition.
3. Scoring and the final transaction run synchronously in the single process, without an await between them. The transaction still rechecks the captured pool revision and returns 409 if it changed. Draft/source conflicts preserve the candidate for editor recovery; partially recomputed cards never become visible.
4. Display-only changes recompute with the same immutable deterministic components, preserving numeric results for the same roster and answers. Answer changes, first publication, withdrawal, and republication may require whole-pool scoring. Canonical roster ordering/tie-breaking uses stable identity. An unchanged normalized source is a no-op for the pool revision and public events.
5. Fix deterministic scoring inputs at first member creation; clients cannot supply or regenerate them. Current nickname/QQ-derived luck and nickname-derived flavor inputs must be decoupled for cosmetic-only edits. Preserve legacy derived components with same-input equivalence tests. Scoring formulas are versioned with the application source. Retakes and withdrawal/republication preserve those inputs.
6. Online clients receive the pool revision, fetch one consistent catalog snapshot and replace their cached public catalog atomically. The server supports ETags; the client fetches full snapshots and ignores already-applied revisions. There is no per-card patch engine.
7. Apply changed identities to market counts, portraits, rarity/sort caches, binder search, open details, and collection summaries. Portrait invalidation includes the complete appearance/pixel-grid content or the published pool revision, so refreshing a QQ avatar at the same number does not reuse stale art. Applying catalog data never writes over `player_saves` or changes inventory.
8. A successful first publish returns the committed own-card projection and versions for the summon ceremony. A completed private preview does not publish anything. Later successful edits show the new card without forcing a ceremony; replay remains an explicit action.
9. An active summon/draw finishes using display state captured with its pending outcome, including after reload; the latest catalog becomes visible at the safe reveal boundary. Withdrawn data is then redacted. Offline play marks the cached pool stale and refreshes when connected; an unavailable current pool is not presented as current.

### SSE delivery and recovery

1. The single dispatcher tails committed `sync_events` with one shared bounded 500-ms poll. It does not hold a database transaction open per connection.
2. Bootstrap returns a `(timeline, seq)` cursor read consistently with resource metadata. Event IDs encode both values. The stream replays subsequent authorized events and then tails new commits. On reconnect, `Last-Event-ID` overrides the initial bootstrap cursor; cursors are not authentication tokens.
3. Delivery is at least once. Clients ignore already-observed resource revisions and reconcile forward; they never apply business mutations from an event body. The client starts each stream from a fresh bootstrap cursor and reconciles resources on reconnect; it does not treat EventSource's internal cursor as evidence of applied state. Failed resource refreshes retry/bootstrap rather than acknowledge an event as a completed sync.
4. Retain invalidations for 24 hours. An expired/ahead-of-database cursor, replay overflow, database restore, or incompatible event schema produces a resync instruction. Fetch new bootstrap/resource snapshots instead of attempting unlimited replay.
5. Use a heartbeat no slower than 20 seconds, bounded per-connection queues, connection/rate limits, and disconnect cleanup. Slow clients reconnect/resync rather than retain unbounded memory. Recheck sessions during heartbeats and stop unauthorized private delivery on revocation/expiry.
6. Configure the reverse proxy for unbuffered, uncached event streams with an idle timeout longer than heartbeats. HTTP/2 on the browser-facing origin avoids the small per-origin HTTP/1 connection budget; tab leadership avoids unnecessary duplicate streams.
7. If SSE repeatedly fails while HTTP works, foreground clients conditionally recheck revisions every 30 seconds with backoff. Stop redundant fallback polling when the stream recovers; a resumed tab always reconciles immediately.

### Operations and initial capacity envelope

- Run a single supervised application process with one app-owned SQLite connection shared with auth when supported. Use local persistent storage, WAL, FULL synchronization, foreign keys, a bounded busy timeout, and a bounded page cache. No live database file sits under the public static directory.
- All transactions are synchronous and short. No transaction spans password hashing, a fetch, SSE lifetime, or roster computation. Large computations must yield or use a bounded worker only if measured event-loop delay requires it.
- Verify the actual driver-bundled SQLite includes the documented WAL-reset fix. Migration, backup, and restore tools must use compatible patched engines. Bound checkpoints, WAL growth, free-disk use, request sizes, and event retention; report busy/latency/resource metrics without recording payloads or identifiers.
- Take daily online-backup snapshots, retain seven daily and four weekly copies as the proposed starting policy, encrypt copies stored off-host, and test restore separately. A raw copy of only the live `.sqlite` file is not the backup procedure. Off-host backup access is configured only with authorization.
- Proposed recovery objectives are at most 24 hours of lost cloud writes after total host loss and a 60-minute tested restore. Preserve browser pending copies; these objectives are targets to validate, not existing guarantees.
- Build in CI and deploy a compatible server artifact/native SQLite driver with `dist/`. Keep schema migrations explicit and back up before migrations. The restore procedure rotates `server_state`'s timeline before resuming HTTP/SSE traffic, preventing old cursors/revisions from silently accepting abandoned-future writes.
- Initial synthetic validation targets 100 SSE connections, 20 active simulated players each saving a 100-KiB snapshot every five seconds, and a 500-card pool with concurrent publication. This models four average save writes/second, not 100 simultaneous SQLite writers.
- On the target-class host, aim for application RSS below 512 MiB, non-auth API p95 below 300 ms, and healthy-connection notification/reconciliation below two seconds after commit behind the actual proxy. These are acceptance targets, not measured capacity; also test synchronized upload bursts and larger legacy-save fixtures.
- Upgrade the storage/service shape when measured contention, event-loop stalls, snapshot limits, or recovery requirements justify it. Keep a single deployment unit until then.

## Plan

1. Approve this technical contract with the behavior and invitation contracts; confirm deployment prerequisites without accessing the server during design.
2. Introduce canonical save/catalog DTOs and migrate the local persistence boundary; preserve legacy copies and add account partition/fencing tests.
3. Add the one-process server, auth schema, application migrations, conditional writes, and database authorization tests.
4. Add committed event delivery and live catalog publication; wire UI/cache updates at safe rendering boundaries.
5. Validate failure/reconnect cases, resource targets, reverse-proxy streaming, backup/restore, and existing gameplay before separately authorized deployment.

## Verification

- Real SQLite integration tests cover CAS races, unique-owner first-create races, receipt replay/mismatch, draft/member versus pool publication conflicts, atomic multi-card visibility, no-op publication, busy handling, and rollback with no emitted event.
- HTTP/SSE authorization tests cover cross-user saves/own-card endpoints, ordinary-user automatic publication without an admin session, public/anonymous scopes, session revocation on an open stream, admin-role changes, CSRF/origin rejection, and absence of private answers/source identifiers in public data.
- Crash/recovery tests interrupt execution between commit and broadcast, bootstrap and subscription, local persistence and upload, and commit and HTTP response. Replay/resync must converge without duplicate mutations.
- Browser tests cover a single answer edit preserving all other answers, shuffled/zero-valued option IDs, appearance-only edits with stable stats, same-QQ new pixel data, draft resume/discard/conflicts, offline publish intent cancellation, live changes in market/binder/details, retake/withdraw/republication with stable identity, updates during a reveal, multiple tabs, account switch, and a stale device after cloud reset/restore.
- Run capacity and restore tests against the target-class machine and proxy with synthetic data; record measured results and limitations before implementation is considered deployable.
- Documentation changes run `node scripts/run-gates.mjs` and `git diff --check`. Implementation adds its backend test entry point and retains `pnpm verify:full`.

## Evidence

Permanent evidence includes [checked-in schema](../../server/migrations/002-app.sql), [real auth/SQLite and online WAL backup/restore tests](../../server/__tests__/cloud.test.ts), [controller retry/epoch tests](../../src/sync/__tests__/client.test.ts), [built-entry smoke verification](../../scripts/verify-server.mjs), and [two-device browser checks](../../scripts/verify-cloud-e2e.ts). [CI](../../.github/workflows/ci.yml) runs those alongside standalone behavior checks. Official references live in [decision 0006](../decisions/0006-self-hosted-sqlite-and-revisioned-sync.md).

The backup test restores synthetic data and verifies abandoned-timeline rejection. It does not measure a production restore time. Target-host load/resource targets and actual reverse-proxy streaming remain operator validation work before rollout.
