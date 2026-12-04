# Event-driven SSE delivery and AstrBot group-card draws

Artifact-Version: 1
Status: Implemented

## Intent

Upgrade SSE change notification from periodic SQLite polling to event-driven push, and provide an atomic bot-draw endpoint for AstrBot integration so group members can draw free daily group cards in chat and see newly collected cards synchronize automatically into their web binder without consuming web pack inventory.

## Contract

- **Event-driven SSE (`server/events.ts`, `server/app.ts`)**: `EventHub` wakes waiting SSE streams directly on committed `sync_events` notifications instead of polling SQLite on a 500 ms interval. Idle SSE streams sleep until a matching event arrives or the 15-second heartbeat deadline elapses. Committed events remain persisted in SQLite for reconnect replay.
- **Bot group-card draw (`POST /api/admin/bot/draw-group`)**: Requires an administrator session or scoped `AdminBearer` credential. Accepts `{ qq, count, dailyLimit, drawAll? }`.
  - Resolves `qq` via `user_qq_bindings`; returns `404` if the QQ number is not bound to an account.
  - Tracks daily usage durably in `bot_daily_draws` keyed by `(user_id, day_key)` (UTC+8 calendar day).
  - Returns structured `status` values (`ok`, `empty_pool`, `quota_exhausted`, `quota_exceeded`) without consuming quota on empty pool or exceeded requests.
  - Draws exclusively from published, non-withdrawn group cards using the game's group-pack weighting (`tierW` + unowned bonus).
  - Appends newly collected `${card.id}:${card.age}` keys to the user's `player_saves.payload.keys` without decrementing web pack inventory (`packs`) or altering web `draws`, increments save revision, and emits a private `save.changed` SSE invalidation so open web tabs update in real time.
  - Resolves talent indices to display names (`tagsResolved`) alongside each drawn `PublicGroupCard` and `isNew` flag for chat card rendering.
- **AstrBot plugin (`astrbot_plugin_100bcards/`)**: Provides WebUI configuration (`_conf_schema.json`), `/邀请码 [n]` with configurable admin/all permission, session-isolated multi-turn `/绑定` keyed by `(unified_msg_origin, sender_id)`, and `/抽卡 [n|全部]` with duplicate card stacking and game-faithful HTML/SVG collage rendering.

## Plan

1. Replace `EventHub` 500 ms polling and `stream.sleep(500)` with event-driven `notify()` / `wait()`.
2. Add migration `005-bot-draws.sql`, `Service.drawBotGroupCards`, OpenAPI route `botDrawGroup`, and regenerate OpenAPI & TypeScript types.
3. Implement `astrbot_plugin_100bcards/` with full WebUI schema, API client, isolated session binder, and gacha card/collage renderer.
4. Add backend integration tests and Python plugin tests, verify visual renders, and run full repository gates.

## Verification

Run `pnpm verify`, `pnpm test:cloud`, `pnpm test:e2e`, and Python unit tests for `astrbot_plugin_100bcards`. Integration tests must prove instant event-driven SSE dispatch, daily quota enforcement, empty-pool handling, web pack preservation, binder synchronization, and `AdminBearer` scoping.

## Evidence

[EventHub](../../server/events.ts), [Service](../../server/service.ts), and [application SSE streaming](../../server/app.ts) implement event-driven `notify()` / `wait()` dispatch with zero 500 ms polling loops. [Migration 005](../../server/migrations/005-bot-draws.sql), [OpenAPI route schemas](../../server/api-schema.ts), and [integration tests](../../server/__tests__/cloud.test.ts) verify instant event-driven delivery, daily bot draw quotas, empty-pool and exceeded-quota handling, web pack preservation, and live binder synchronization.

The [AstrBot plugin](../../astrbot_plugin_100bcards/main.py), [configuration schema](../../astrbot_plugin_100bcards/_conf_schema.json), [card/collage renderer](../../astrbot_plugin_100bcards/card_renderer.py), and [Python test suite](../../astrbot_plugin_100bcards/tests/test_plugin.py) implement WebUI settings, configurable `/邀请码`, sender-isolated `/绑定`, and `/抽卡` with duplicate stacking.
