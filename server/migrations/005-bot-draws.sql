CREATE TABLE bot_daily_draws (
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  day_key TEXT NOT NULL,
  used_count INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(user_id, day_key)
);
CREATE INDEX bot_daily_draws_day ON bot_daily_draws(day_key);
