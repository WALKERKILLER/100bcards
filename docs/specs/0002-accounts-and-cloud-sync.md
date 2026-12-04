# Optional Accounts, Cloud Saves, and Shared Group Cards

Artifact-Version: 1
Status: Implemented

## Intent

Provide optional accounts, cross-device game saves, and server-authorized live group cards while keeping guest play and existing save recovery. Implementation follows this approved reference contract; deployment remains a separate operator action. Backend rationale and sources belong to [decision 0006](../decisions/0006-self-hosted-sqlite-and-revisioned-sync.md); storage, HTTP/SSE, and deployment details belong to the [self-hosted architecture contract](0003-self-hosted-sync-architecture.md).

In scope: invitation accounts, explicit cloud-save enrollment, account-isolated local persistence, conflict recovery, self-service questionnaire/card editing, automatic live group-card publication, and system administration on the owner's existing approximately 2-vCPU/2-GB server. There is one site-wide group pool.

Out of scope: trading, payments, rankings, server-authoritative draws, seamless merging of simultaneous offline play, multi-group tenancy, QQ/WeChat OAuth, and guaranteed offline cold-start installation. Continuing an already loaded game without the backend is required; an installable offline asset cache is a separate feature.

### Product boundaries

- Personal progress remains client-authoritative, with explicit conflict selection when both devices advance. Server-issued draw operations are outside this contract.
- [Invitation registration and password sessions](0004-invitation-accounts-and-openapi.md) own authentication and administrator API access.
- Use one persistent group-card identity per account in the site pool; redoing the questionnaire edits that identity rather than creating another card.
- Validate the server's remaining resources with representative tests. Publication consent must distinguish cloud processing from publication of nickname, optional birthday/MBTI/wish, and avatar.

## Contract

### Accounts and authorization

1. Guest gameplay does not require an account or backend response. Cloud upload starts only after login and explicit enrollment; a login alone never uploads a legacy group roster.
2. Authentication uses Better Auth and server-backed sessions. Sessions, credentials, email addresses, and authorization flags are excluded from save exports, conflict snapshots, and public card documents. QQ avatar input grants no account or administrator identity.
3. Each save read/write resolves its owner from the verified server session. Browser-provided `user_id`, local admin flags, and user-editable profile metadata cannot grant access.
4. Only a trusted server-side role assignment grants administrator access. Ordinary users can publish, edit, or withdraw their own card; they cannot grant roles, change another user's card/answers, or export raw rosters. Their editable profile title/role is display text, not an authorization role. Administrators maintain the service; routine card publication never requires their action. Administrator permissions are checked on each privileged operation against current server-owned state.
5. Authentication secrets stay server-side. The database is not exposed to browsers. Every server mutation checks its declared identity/ownership, request origin/CSRF rules, and input validation, including requests that bypass the interface.
6. Logout or account switching stops synchronization, invalidates in-flight callbacks, and closes the previous account's runtime view before another owner's state is loaded. Pending changes remain in the original account's local partition and cannot upload under a new session.

### Save contents and ownership

1. The personal save contains game progress, inventory, claim state, pending/parked reveals, preferences, stable card references, and any display projection needed to finish a pending reveal. Ordinary collection display resolves against the latest published pool. The save excludes raw questionnaires, QQ source identifiers/URLs, administrative state, and another user's unpublished records.
2. Private questionnaire submissions and published cards occupy different server-owned records. Public card responses use an allowlist of display fields; selecting public cards never returns questionnaire answers, email, QQ identifiers, or source image URLs.
3. Guest data, each account's save, sync metadata, and conflict copies have separate ownership. Account snapshots and pending uploads use transactional local storage so a crash cannot mark an unpersisted save as uploaded; IndexedDB owns transactional local records.
4. Import reads `human-archive-pixel-2` without altering the original until conversion validates. Legacy collected cards, inventory, pity, claims, and pending reveals survive. Private local group cards remain renderable locally without publishing other people's answers.
5. Independently created local member numbers are not global identity. Shared cards receive server-issued identity and stable numeric rendering IDs compatible with the current card-key range; migration records an explicit mapping instead of matching by nickname or QQ.
6. Server validation limits schema versions, JSON size/depth, field lengths, numeric ranges, card references, and allowed transitions in the sync protocol. Invalid or unsupported data leaves the last valid remote and local versions intact. These checks do not certify client-authored draw outcomes.

### Synchronization and conflicts

1. Each cloud record has a server-issued monotonically increasing revision and schema version. A client persists the last acknowledged revision and local dirty state. Device wall clocks do not choose a winning save.
2. Initial creation succeeds only if no cloud record exists. Updates compare the expected revision and replace the snapshot atomically while incrementing the revision. No alternative server endpoint can bypass this conditional write path.
3. A stale revision returns a conflict without mutation. When both local and cloud copies have changed, automatic uploads stop and the interface offers choosing the device copy, choosing the cloud copy, or exporting either copy. Both snapshots are preserved for recovery before replacement; inability to persist a recovery copy stops replacement. The system never unions collected cards while also combining inventory, nor resolves inventory, pity, or claim counters with sums or maxima.
4. Local-only changes upload when the known cloud revision still matches. Remote-only changes download only while the local save is clean. An unlinked legacy save and an existing cloud save require a choice rather than timestamp comparison.
5. Uploads coalesce complete persisted snapshots, use a bounded debounce and one write in flight, and retry with backoff. A stable mutation identity and server-side deduplication or reconciliation prevent an uncertain network result from applying twice.
6. Acknowledging one snapshot does not mark later local edits clean. Reconnecting, refreshing a session, or resuming a tab rechecks ownership and remote revision before draining pending data. A late response for a previous account/session is ignored.
7. Multiple tabs coordinate both local save mutation and upload ownership. Serializing only network writes is insufficient: a tab with stale in-memory progress must reload or stop mutation before overwriting the shared local snapshot.
8. A received cloud save is validated before replacing local state. Draw/reveal operations reach a safe persisted boundary before another save is applied, preserving pre-drawn outcomes and avoiding a free reroll.
9. Resetting/deleting a cloud save is explicit and revisioned. Deletion state prevents an old offline device from silently recreating it; only an explicit new-game/re-enrollment action can start a new save generation. Guest reset, cloud reset, and account deletion are distinct actions.
10. The interface distinguishes local-only, pending, syncing, synced, offline, conflict, and error conditions, with a server-acknowledged last-sync time. Local quota or network failures preserve the last durable copy and do not report success.
11. A committed save change notifies the same account's other online devices. Clean devices fetch and apply it at a safe boundary; dirty devices retain local progress and enter conflict recovery. Notification receipt alone never marks a save synchronized.

### My group card and editing

1. A signed-in user's group page exposes their current card plus separate profile, questionnaire, and appearance editing entries. An account without a card enters the existing consent/questionnaire/studio flow. First-time cloud drafting allocates one persistent member identity, which enters the pool at first publication; subsequent edits, a full retake, withdrawal, and republication reuse it.
2. Profile editing covers nickname, title, wish, optional birthday, and MBTI. Appearance editing reuses QQ/local-image pixelization and the existing custom-avatar, outfit, accessory, scene, and sky controls. It shows the standard card preview rather than requiring the questionnaire to be repeated.
3. Questionnaire editing lists the original questions and the owner's selected options. The user can reopen any question, change that answer, and return to the overview without changing other answers. Full retake clears only the working draft's answers; the published card remains until a complete replacement is saved.
4. Answers use stable question IDs, semantic option values, and a questionnaire version, not shuffled screen positions. The form displays neither internal dimensions/weights nor explanations of how changing a particular answer affects the algorithm. A completed draft still needs all required answers before publication.
5. Editing updates a private draft, saved locally first and synchronized to the owner's account. Leaving/reopening the editor resumes it; discard returns to the current published source. Draft state is visibly distinct from the public card and is never included in the public pool.
6. The explicit `Save and update card` action automatically publishes the submitted draft after server validation, with no review queue, approval flag, or administrator step. Autosaving unfinished edits alone does not publish them. Validation or network failures preserve both the draft and the last published version; the interface reports which copy is saved.
7. An offline explicit publish action may persist an exact pending publish intent. Reconnection publishes only that unchanged, complete candidate after ownership/version checks; editing again cancels an unsent older intent. The interface says pending until the server commits. A newer server draft/source stops automatic replay and presents conflict recovery.
8. The owner can request a private preview of a complete draft. It is provisional until publication because other members may update the pool. Successful first publication presents the summon ceremony using the committed result; later updates show the updated card and offer an explicit replay without forcing another ceremony.
9. Separate draft and member-source revisions detect two-device edits to the same card. Keep both drafts on conflict and allow comparison/reapplication rather than silent last-write-wins. Another member's pool update alone does not invalidate this owner's edits.
10. Appearance/profile-only edits do not reroll deterministic scoring inputs. Fix a server-owned scoring seed per member, separate it from mutable nickname/QQ/avatar fields, and preserve it across retakes and republication. Changing actual answers may change attributes/talents and the roster-derived rarity distribution. Preserve legacy deterministic components during migration rather than silently rerolling existing cards.

### Automatic publication and recovery

1. Publication requires authenticated ownership and separate consent for cloud processing and public card display. The server validates the complete candidate and computes stats using versioned scoring code; raw answers remain private to their owner and the scoring service.
2. Automatically commit the member's submitted source, all affected public projections, and the new pool version as one publication. There is no administrator approval/rejection state. Incomplete/invalid drafts and uncommitted computations remain private.
3. Editing a scoring answer, joining, or withdrawing can affect the whole published pool. Appearance/profile-only edits update display data without statistical rerolls. The deployed scorer defines the scoring rules, and the pool response carries its committed revision; a draw uses one consistent catalog snapshot. An unchanged save does not create duplicate cards or unnecessary pool updates.
4. Collected group-card identities remain stable while their display resolves to the latest published projection. Pool updates invalidate portrait, rarity, search, and detail caches without replacing personal progress. Attributes and current collection summaries may change with the published pool; already-earned rewards are neither reissued nor revoked.
5. Users can withdraw their own card immediately and republish the same identity from a complete draft. Withdrawal stops new draws and supplies a redacted display tombstone on connected clients; an active reveal reaches its safe update boundary first, and already downloaded offline copies cannot be recalled immediately. Collection bookkeeping and unrelated progress remain intact.
6. Avatar publication uses validated pixel-grid/custom-avatar data. Raw source photos, arbitrary fetch URLs, QQ numbers, and private scoring seeds are not part of the public payload. A private preview returns only that user's derived card, never other people's answers or draft-dependent projections.
7. Legacy roster import never automatically publishes or claims ownership of other people's submissions. Shared publication requires a separate authorized, consent-aware migration. Personal save import cannot modify the shared pool.
8. Users can export their personal progress and request deletion/withdrawal of their owned cloud data. The deletion interface describes the scope of personal data removal, public-card redaction, and backup retention before confirmation.

### Deployment boundary

1. Configure invitation issuance, auth abuse limits, explicit origin allowlists, and server-side authorization before enabling remote writes. A backend failure leaves local gameplay available.
2. Use isolated local/test environments and synthetic fixtures for CI. Test jobs never require production credentials or real questionnaire submissions.
3. Keep versioned database migrations and test a backup restore before public rollout. Define ownership, backup retention, and rollback for account data and published card versions before provisioning production.

## Plan

1. Establish the approved behavior and architecture contracts, then validate deployment assumptions separately.
2. Define the typed save boundary at `load()`/`storeSave()` and `bootGame()`; use one validated persistence path rather than wiring all callers independently. Add stable card identity and account storage conversion without changing draw rules.
3. Implement account-scoped persistence, auth UI, atomic cloud writes, and conflict recovery; verify with synthetic multi-device fixtures.
4. Split private source/drafts from display-only published cards, implement self-service partial edits and automatic server publication, and retain the summon/preview presentation.
5. Add the integration/CI coverage below, run existing verification, and separately authorize production provisioning and rollout.

## Verification

- Unit evidence: schema validation, legacy conversion, owner partitioning, conflict decisions, stale acknowledgements, deletion generations, stable group identities, semantic answer updates, and stable scoring seeds across cosmetic edits/retakes.
- Database integration: user A cannot read/write user B's save; anonymous writes and self-granted roles fail; two writes with one expected revision allow at most one mutation; repeated mutations and first-save creation races are safe.
- Authorization integration: direct HTTP/SSE requests cannot bypass ownership, revision checks, revocation, or raw-answer privacy; editing another member's guessed ID fails. Public payload assertions reject source identifiers and unpublished fields.
- Browser evidence: guest play with unavailable backend; invitation registration/password login; explicit import; sequential desktop/mobile handoff; independent offline progress requiring a choice; retry after a lost response; session expiry; account switch during upload; simultaneous tabs; reset with an older offline device.
- Group evidence: ordinary first publish becomes visible without any admin login; a one-question edit preserves the other answers; a new avatar with unchanged QQ invalidates the portrait cache; nickname/appearance edits do not reroll stats; full retake, discard, offline publish intent, conflict recovery, live cross-device updates, and withdrawal/republication preserve identity and unrelated progress.
- Existing checks: `pnpm verify:full` plus the new backend integration entry point established during implementation. Current UI tests remain behavior evidence, not proof of remote authorization.
- Deployment evidence: representative-network auth/read/write tests and a synthetic backup/restore rehearsal; report their actual scope rather than infer production reliability from a local build.

## Evidence

The implementation lives in [the cloud controller](../../src/sync/client.ts), [HTTP/session boundary](../../server/app.ts), [SQLite domain service](../../server/service.ts), and [runtime integration](../../src/engine/bootstrap-game.js). Permanent evidence is [data/legacy equivalence tests](../../src/core/__tests__/cloud-contract.test.ts), [controller acknowledgement tests](../../src/sync/__tests__/client.test.ts), [auth/database/recovery integration tests](../../server/__tests__/cloud.test.ts), [two-device cloud browser checks](../../scripts/verify-cloud-e2e.ts), and [standalone gameplay regression](../../scripts/verify-e2e.mjs).

[Deployment](../deployment.md) documents runtime configuration and backup/restore. The actual HTTPS proxy and target-host capacity/recovery-time targets remain unmeasured; local tests do not establish production readiness.
