# Verified QQ binding credentials and live QQ avatars

Artifact-Version: 1
Status: Implemented

## Intent

Support verified 1-to-1 binding between a web account and a QQ number for group bot integration (such as AstrBot). The owner approved this feature in the implementation request. Users must never self-declare or type a QQ number directly to bind in the web UI; binding requires issuing a short-lived, single-use credential in the web account panel and verifying it through an authenticated bot/administrator API from the QQ group. Once bound, the user's real QQ avatar displays live in the web UI, and cloud group-card creation automatically uses the bound QQ avatar without manual QQ input.

## Contract

- **User-issued binding credentials (`POST /api/me/qq-bind-code`)**: An authenticated account can request a short-lived (5-minute), single-use binding credential (`QQ-XXXX-XXXX`). Generating a new credential invalidates any prior unused credential for that account. The server returns the raw code once and stores only its SHA-256 digest.
- **No direct client-side QQ binding**: No web endpoint accepts a user-supplied QQ number to create or modify a binding. Self-service unbinding (`DELETE /api/me/qq-binding`) is allowed and emits an `account.changed` SSE event.
- **Bot / administrator verification (`POST /api/admin/qq-bindings/verify`)**: Requires a valid administrator session or scoped `AdminBearer` credential (with current role, expiry, and revocation checked on every request). Accepts `{ username, code, qq }` where `qq` is 5–12 ASCII digits. Atomically verifies that `username` matches the credential's owner, the credential is unused and unexpired, and `qq` is not already bound to a different account; marks the credential used; upserts the account's 1-to-1 QQ binding; records an audit entry; and emits a private `account.changed` SSE invalidation so the user's browser updates immediately.
- **Bot binding lookup (`GET /api/admin/qq-bindings/{qq}`)**: Allows `AdminBearer` or admin sessions to resolve a bound QQ number to `{ username, qq, boundAt }` (or `404` when unbound). `AdminBearer` remains strictly barred from reading personal saves, private questionnaires, granting roles, or issuing tokens.
- **Same-origin live QQ avatar (`GET /api/me/qq-avatar`)**: Returns the bound QQ's avatar image from `q1.qlogo.cn` for the authenticated owner (or `404` if unbound), avoiding browser CORS tainting when pixelating the avatar into a group card. Public group-card projections continue to store only pixelated `pxGrid` and never expose raw QQ numbers or URLs.
- **Frontend UX**:
  - Account modal displays a 「QQ 绑定」 section with one-click credential generation, live countdown, copy button, and real-time SSE update upon group verification (plus unbind / rebind).
  - Topbar pill and account profile card display the live QQ avatar once bound.
  - In cloud mode, the group-card QQ avatar tab removes manual QQ number entry: if bound, it automatically loads and pixelates `/api/me/qq-avatar`; if unbound, it guides the user to bind via the account panel (while keeping local image upload and custom pixel studio available). Offline standalone mode retains its original manual QQ input unchanged.

## Plan

1. Add migration `server/migrations/004-qq-binding.sql` for `user_qq_bindings` and `qq_bind_tokens`.
2. Add binding methods to `server/identity.ts`, OpenAPI schemas to `server/api-schema.ts`, and routes to `server/app.ts`; regenerate OpenAPI and TypeScript types.
3. Add `account.changed` SSE handling and binding methods to `src/sync/client.ts`.
4. Update `AccountPanel.tsx`, `AdminPanel.tsx`, `06-cloud.css`, and cloud-mode group studio in `bootstrap-game.js`.
5. Add integration tests in `server/__tests__/cloud.test.ts` and run full verification gates and browser suites.

## Verification

Run `pnpm verify`, `pnpm test:cloud`, and `pnpm test:e2e`. Integration tests must prove: credential issuance and single-use atomic verification, username/code mismatch rejection, expiry, 1-to-1 QQ conflict rejection (`409`), bot lookup, self-service unbind, `AdminBearer` scope boundaries, and private `account.changed` SSE delivery.

## Evidence

The [QQ binding migration](../../server/migrations/004-qq-binding.sql), [identity service](../../server/identity.ts), [OpenAPI route schemas](../../server/api-schema.ts), and [application server](../../server/app.ts) implement single-use binding credentials, bot verification/lookup under scoped `AdminBearer` credentials, private `account.changed` SSE notifications, and same-origin QQ avatar proxying.

The [integration test suite](../../server/__tests__/cloud.test.ts) verifies credential replacement, hashed storage, role boundaries, replay/expiry/mismatch rejection, 1-to-1 QQ conflict rejection (`409`), bot lookup, SSE invalidation, same-origin avatar proxying, and self-service unbinding. [AccountPanel](../../src/components/AccountPanel.tsx), [sync client](../../src/sync/client.ts), and [cloud group studio](../../src/engine/bootstrap-game.js) implement the credential issuance UI, live QQ avatar display, and automatic cloud group-card pixelation without manual QQ entry.
