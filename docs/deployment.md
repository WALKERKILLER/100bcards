# Self-hosted deployment

This operator reference covers the optional single-process backend. [Architecture](architecture.md) owns module boundaries; [the sync contract](specs/0003-self-hosted-sync-architecture.md) owns wire behavior and capacity targets. Commands below assume the repository root as the working directory. No production service is provisioned by the repository.

## Build and configuration

Use a supported Node LTS release satisfying [package.json](../package.json) and its pinned pnpm. Install/build on a compatible CI machine rather than the 2-GB runtime host:

```sh
pnpm install --frozen-lockfile
VITE_CLOUD_ENABLED=true pnpm build
```

Ship `dist/`, `dist-server/`, `package.json`, `pnpm-lock.yaml`, and production dependencies. Install native `better-sqlite3` for the destination OS, CPU architecture, and Node ABI; do not copy arbitrary workstation `node_modules`. A compatible native build toolchain is needed if a prebuilt binary is unavailable. Keep the pinned SQLite driver: startup rejects an engine older than 3.51.3.

Without the Vite flag, `dist/` is the standalone edition and needs only static hosting. Cloud builds use root-relative `/api/` requests and must be hosted at `/` with the API on the same HTTPS origin. This flag is public configuration and contains no credentials.

Supply runtime variables through your service manager's protected environment. The application does not load an environment file automatically.

| Variable | Meaning |
|---|---|
| `APP_ORIGIN` | Exact public HTTPS origin, with no path, matching the browser origin and cookies |
| `AUTH_SECRET` | Operator-generated random authentication secret, at least 32 characters; keep stable across restarts |
| `DATABASE_PATH` | Local persistent SQLite path outside `dist/`; default `var/game.sqlite` |
| `PORT` | Local API/static listener; default 8787, bound to `127.0.0.1` |

Restrict the service account, database directory, and backups to the operator. Run exactly one application process against the database. Do not use a shared/network filesystem. Configure rotation or suppression of proxy access logs according to the deployment's privacy policy. Do not log request bodies, cookies, Authorization headers, passwords, invitation codes, CAPTCHA answers, or questionnaire data.

## Initialize and run

Apply checked-in migrations explicitly before starting:

```sh
node dist-server/manage.mjs migrate
node dist-server/main.mjs
```

For development, the equivalent commands are `pnpm db:migrate` and `pnpm dev:server`. Use your existing supervisor with automatic restart and a working directory containing `dist/`. Startup fails when schema or required authentication configuration is missing.

Create the initial invitation in a private operator terminal:

```sh
node dist-server/manage.mjs invite 1
```

The command prints one single-use invitation valid for seven days. Use it in the registration dialog with a unique account name, password, repeated password, and the image CAPTCHA. Save the password securely; this edition has no password-recovery service. Invitation codes and API credentials are intentionally shown once. Do not put them in shell history, public logs, issues, or screenshots.

After registration, assign the server-owned administrator role to that account. The final argument is the account name:

```sh
node dist-server/manage.mjs admin operator_account
```

Refresh synchronization or sign in again. Open **账号与云存档 → 管理员 · 邀请与 API** to generate/revoke invitations or create/revoke scoped API credentials. The local standalone passphrase has no backend authority. There is no default account, initial password, public administrator bootstrap, or first-user privilege. Users publish their own cards automatically.

Registration and password login use durable account/global request budgets; CAPTCHA issuance uses browser-binding/global budgets. Password hashing/verification permits at most two simultaneous jobs. These limits protect a small host but can reject bursts; tune only after measuring. No SMTP configuration is required. The complete API and authentication boundaries are in [API reference](api/README.md).

## Reverse proxy

Keep the existing HTTPS proxy. Either forward all requests to the Node listener, which also serves `dist/`, or serve `dist/` directly and forward `/api/`. The following locations belong inside an already configured Nginx HTTPS server; they do not configure certificates or DNS:

```nginx
location /api/events {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Connection "";
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 75s;
}

location / {
    proxy_pass http://127.0.0.1:8787;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    client_max_body_size 3m;
}
```

Enable HTTP/2 on the public origin. The server emits 15-second SSE heartbeats; test delivery through the actual proxy rather than assuming localhost results apply. Keep database and backup paths outside every publicly served directory.

## Back up and restore

Create an online snapshot using the shipped SQLite driver:

```sh
node dist-server/manage.mjs backup var/backups/daily.sqlite
```

This uses SQLite's online backup API, including committed WAL state. Copying only a running database's main file is not sufficient. Schedule daily backups, retain seven daily and four weekly copies, encrypt off-host copies, and monitor disk space. Scheduling, retention, encryption, and off-host credentials remain operator configuration.

For a restore, stop the service first, preserve the current database together with its WAL/SHM sidecars, and install the chosen backup at `DATABASE_PATH`. Do not leave sidecars from the replaced database beside the restored file. Before allowing traffic:

```sh
node dist-server/manage.mjs migrate
node dist-server/manage.mjs restore-fence
node dist-server/main.mjs
```

`restore-fence` changes the server timeline. Connected/stale browsers must reconcile and explicitly recover divergent history; they cannot replay abandoned-future mutations against a restored database. Ordinary restarts do not rotate this timeline.

After deploying a psychometric scoring calibration change, recompute existing materialized `group_cards` projections in place (bumping `pool_revision` so connected clients refresh automatically):

```sh
node dist-server/manage.mjs recompute-pool
```

For development, the equivalent command is `pnpm db:recompute-pool`.

Back up before upgrades. Migrations are checksummed and forward-only; rollback pairs the matching application release with a rehearsed database restore rather than editing applied migration files. Account deletion removes live private records and redacts the public card; offline downloads and retained backups expire separately. Operator backup retention must match the published policy.

## Release checks

Run `pnpm verify:full` in the build environment and test invitation registration, image readability, sequential device handoff, offline conflict choices, SSE through HTTPS, and a backup restore with synthetic data on the target host. Observe process RSS, event-loop latency, API latency, WAL/disk growth, and backup duration without recording payloads or account identifiers.

The implementation caps active published cards at 500, save payloads at 2,000,000 UTF-8 bytes, application writes at 120 per account per minute, and event queues per client. It retains invalidations for 24 hours and mutation receipts for seven days. These bounds control work; they are not measured throughput or availability guarantees.
