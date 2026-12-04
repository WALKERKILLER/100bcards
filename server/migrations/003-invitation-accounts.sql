CREATE TABLE user_accounts (
  user_id TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE
);
CREATE TABLE invitations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code_hash TEXT NOT NULL UNIQUE, code_hint TEXT NOT NULL,
  created_by TEXT REFERENCES user(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
  used_at INTEGER, used_by TEXT REFERENCES user(id) ON DELETE SET NULL, revoked_at INTEGER
);
CREATE TABLE admin_tokens (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE, label TEXT NOT NULL, prefix TEXT NOT NULL,
  created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER
);
CREATE TABLE captcha_challenges (
  id TEXT PRIMARY KEY, answer_hash TEXT NOT NULL, binding_hash TEXT NOT NULL,
  image BLOB NOT NULL, expires_at INTEGER NOT NULL
);
CREATE INDEX captcha_expiry ON captcha_challenges(expires_at);
