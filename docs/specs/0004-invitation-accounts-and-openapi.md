# Invitation accounts, administrator access, and OpenAPI

Artifact-Version: 1
Status: Implemented

## Intent

Provide invitation-only account registration and password login. The owner approved this change in the implementation request. Preserve the game, account-local save partitions, conflict recovery, and automatic self-service group-card publication defined in [0002](0002-accounts-and-cloud-sync.md). This contract owns registration and administrative API behavior; [0003](0003-self-hosted-sync-architecture.md) owns synchronization.

## Contract

- Registration requires a unique case-insensitive account name, password, matching password confirmation, an unused unexpired invitation, and a valid one-use image CAPTCHA. Account names use 3–32 ASCII letters, digits, or underscores. Passwords use 8–128 characters and are never trimmed, logged, exported, or stored in browser persistence.
- Better Auth owns password hashing, verification, and server-backed sessions. Public APIs expose account names rather than email addresses. Internal adapter email aliases are not contact addresses, do not accept mail, and never appear in public/account DTOs. The application exposes no general Better Auth signup/reset endpoint that could bypass invitations.
- Invitation redemption and credential-user creation commit atomically after hashing outside the transaction. Concurrent requests cannot redeem the same invitation twice. Failed validation leaves the invitation available. First registration does not automatically grant administration.
- CAPTCHA responses contain a raster image and opaque challenge identity, never the answer. Challenges expire, bind to an HttpOnly browser cookie, and become unusable after an answer attempt. Registration/login/CAPTCHA requests have durable bounded budgets; password work has bounded concurrency.
- Administrators use a server-verified role to generate batches of 1–100 single-use invitations, choose expiration, list masked issuance/usage state, and revoke unused invitations. Raw invitation codes are returned once and stored server-side only as digests.
- Administrators can create/revoke limited API credentials. A bearer credential authorizes invitation management only, not personal saves, private answers, role grants, or creation of more credentials. Each request rechecks the owner’s current administrator role and credential expiry/revocation. The server stores only the token digest; the interface reveals a newly created token once.
- An operator CLI can issue the first invitation and assign administration to an existing account. No default password, built-in invitation, or public bootstrap grant exists.
- Every shipped `/api` operation has an OpenAPI 3.1 operation identifier, request/response/error schemas, and an explicit session/bearer/public boundary. Runtime request validation and the OpenAPI document share schemas. Generated TypeScript operation types are checked for drift in CI.
- Account UI and administrator tools reuse the game’s native dialog, warm paper, ink, and gold styles. Personal group-card publication remains automatic and does not require administrator approval.
- This edition provides no email or password-recovery service. The UI states that users must retain their password; account recovery is a separate product capability.

## Plan

1. Add username, invitation, CAPTCHA, and scoped administrator-token persistence and migrate authentication.
2. Replace the login/registration interface and add invitation/token administration.
3. Define all API schemas, publish OpenAPI, generate TypeScript types, and add drift checks.
4. Update deployment/privacy documentation and verify registration races, CAPTCHA reuse, scoped bearer access, real sessions, cross-device sync, and original gameplay.

## Verification

Use real SQLite/Better Auth integration tests for credential login, invitation atomicity, CAPTCHA binding/expiry/reuse, role/token revocation, and request validation. Browser tests cover registration, login, administrator issuance, and the existing synchronization/card lifecycle. Run the existing standalone browser regression and all governance/type/build gates.

## Evidence

The [identity service](../../server/identity.ts) and [migration](../../server/migrations/003-invitation-accounts.sql) own atomic invitation redemption, CAPTCHA consumption, and credential digests. [Real auth/SQLite integration tests](../../server/__tests__/cloud.test.ts) cover password sessions, duplicate accounts, concurrent redemption, invalid/expired/replayed challenges, role checks, and scoped-token expiry/revocation.

[Runtime route schemas](../../server/api-schema.ts) generate the [OpenAPI document](../api/openapi.json) and [operation types](../../src/sync/api-types.ts). The [generator](../../scripts/generate-api.ts) checks reproducibility in [CI](../../.github/workflows/ci.yml). [Account](../../src/components/AccountPanel.tsx) and [administrator](../../src/components/AdminPanel.tsx) interfaces use these types and the existing visual system.

The [built-server check](../../scripts/verify-server.mjs) exercises operator migration/invitation/role entries. The [two-device browser suite](../../scripts/verify-cloud-e2e.ts) covers registration/password login, administrator issuance, and synchronization/card lifecycles; the [standalone suite](../../scripts/verify-e2e.mjs) retains original gameplay evidence.

Production provisioning is separate. Actual HTTPS proxy behavior, physical-device CAPTCHA usability, and resource/load targets on the 2-GB host remain unmeasured.
