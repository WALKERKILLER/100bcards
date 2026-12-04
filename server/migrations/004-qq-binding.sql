CREATE TABLE user_qq_bindings (
  user_id TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
  qq TEXT NOT NULL UNIQUE,
  bound_at INTEGER NOT NULL,
  bound_by TEXT
);
CREATE TABLE qq_bind_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL UNIQUE,
  code_hint TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);
CREATE INDEX qq_bind_tokens_user ON qq_bind_tokens(user_id);
CREATE INDEX qq_bind_tokens_expiry ON qq_bind_tokens(expires_at);
