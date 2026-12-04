# API reference

The backend publishes OpenAPI 3.1 at `GET /api/openapi.json`. The checked-in [OpenAPI document](openapi.json) and [TypeScript paths, components, and operations](../../src/sync/api-types.ts) are generated from the runtime route schemas in [server/api-schema.ts](../../server/api-schema.ts). They describe all shipped account, invitation, save, group-card, event, and administrator operations. Do not edit generated files.

Run `pnpm api:generate` after changing a route/schema. `pnpm api:check` regenerates in memory and rejects artifact drift; the verification pipeline and CI run it. The client consumes generated operation types for account and administrator requests. `GameSave` remains a versioned JSON object with opaque game-owned fields; [save validation](../../src/core/cloud-contract.ts) enforces size, depth, references, and private-field exclusions.

## Authentication

Registration requires an invitation, a matching password confirmation, and a one-use image CAPTCHA bound to an HttpOnly cookie. Fetch `/api/auth/captcha`, display its `imageUrl`, then submit the challenge ID and the answer with the registration fields. Password login uses `/api/auth/login`; `/api/auth/logout` is idempotent and also accepts an expired/absent session. All other raw authentication-library routes return 404. No email delivery or password-recovery API is exposed.

Browser sessions use HttpOnly cookies. HTTPS uses the secure cookie prefix. Every browser mutation requires JSON and an exact matching `Origin`. The bootstrap and event endpoints accept optional sessions; personal save and own-card operations require the current account's session. Never infer authority from a display title, local passphrase, or uploaded save.

Administrator invitation list/create/revoke operations also accept `Authorization: Bearer` with a scoped credential created through an administrator session. A non-browser bearer client may omit `Origin`; a mutation with an incorrect supplied origin is rejected. The credential grants only invitation management. It cannot read saves/private cards, grant roles, or create credentials. The server rechecks expiry, revocation, and the owner's current role on each request.

Use a protected process environment for `API_ORIGIN` and `ADMIN_API_TOKEN` in automation, then send the following request. The response contains raw invitation codes once; handle it as private output. The server stores only digests.

```sh
curl --fail-with-body --silent --show-error \
  "${API_ORIGIN}/api/admin/invitations" \
  -H "Authorization: Bearer ${ADMIN_API_TOKEN}" \
  -H 'Content-Type: application/json' \
  --data '{"count":10,"expiresInDays":7}'
```

Do not enable shell tracing or persist authorization headers in job logs. Invitation listing returns masked hints and usage/expiry/revocation state; it cannot recover the raw codes. Credential creation/list/revoke requires an administrator browser session. Initial operator setup lives in [deployment](../deployment.md).

## Synchronization and errors

Use bootstrap metadata and the expected revision/timeline/generation fields when writing. A save or publication mutation ID is an idempotency key, not an authorization credential. A retry must use the identical request. The [synchronization contract](../specs/0003-self-hosted-sync-architecture.md) owns conflict, retry, withdrawal, and restore behavior.

SSE sends `heartbeat`, `pool.changed`, `save.changed`, `group-card.private.changed`, `resync`, and `auth.expired` invalidations. Event IDs use `timeline:sequence`. Only the authenticated owner receives private events. Fetch canonical HTTP resources after notifications; never treat an event as a business mutation.

Errors use `{"error":"..."}`. Check the HTTP status: 400 invalid login credentials, 401 missing/expired authentication, 403 permission/origin failure, 404 missing resource, 409 revision or account conflict, 413 oversized payload, 422 invalid input, 429 exhausted budget, or retryable 503 service pressure. A 500 response reports an internal failure without returning private input.
