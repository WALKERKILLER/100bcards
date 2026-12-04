CREATE TABLE server_state (id INTEGER PRIMARY KEY CHECK(id=1), timeline TEXT NOT NULL, pool_revision INTEGER NOT NULL);
CREATE TABLE user_roles (user_id TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE, role TEXT NOT NULL CHECK(role='admin'));
CREATE TABLE player_saves (owner_id TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE, generation TEXT NOT NULL, revision INTEGER NOT NULL, schema_version INTEGER NOT NULL, payload TEXT, deleted INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL);
CREATE TABLE group_members (
  uid INTEGER PRIMARY KEY AUTOINCREMENT CHECK(uid>0 AND uid<500000),
  id TEXT NOT NULL UNIQUE, owner_id TEXT UNIQUE REFERENCES user(id) ON DELETE SET NULL,
  member_revision INTEGER NOT NULL DEFAULT 0, draft_revision INTEGER NOT NULL DEFAULT 0,
  base_revision INTEGER NOT NULL DEFAULT 0, published INTEGER NOT NULL DEFAULT 0,
  source TEXT, draft TEXT NOT NULL, deterministic TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE group_cards (uid INTEGER PRIMARY KEY REFERENCES group_members(uid) ON DELETE CASCADE, card TEXT NOT NULL);
CREATE TABLE sync_events (seq INTEGER PRIMARY KEY AUTOINCREMENT, owner_id TEXT REFERENCES user(id) ON DELETE CASCADE, kind TEXT NOT NULL, revision INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX sync_events_scope ON sync_events(owner_id,seq);
CREATE INDEX sync_events_expiry ON sync_events(created_at);
CREATE TABLE mutation_receipts (owner_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE, operation TEXT NOT NULL, mutation_id TEXT NOT NULL, hash TEXT NOT NULL, result TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(owner_id,operation,mutation_id));
CREATE INDEX mutation_receipts_expiry ON mutation_receipts(created_at);
CREATE TABLE admin_actions (id INTEGER PRIMARY KEY, actor_id TEXT NOT NULL, action TEXT NOT NULL, target_id TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE auth_budgets (key TEXT PRIMARY KEY, started_at INTEGER NOT NULL, count INTEGER NOT NULL);
CREATE INDEX auth_budgets_expiry ON auth_budgets(started_at);
