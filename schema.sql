CREATE TABLE IF NOT EXISTS league_members (
  league_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  name TEXT NOT NULL,
  day TEXT,
  day_score INTEGER,
  hits30 INTEGER,
  n30 INTEGER,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (league_id, player_id)
);

CREATE TABLE IF NOT EXISTS push_subs (
  endpoint TEXT PRIMARY KEY,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  tz TEXT NOT NULL,
  last_played TEXT,
  last_sent TEXT,
  created_at TEXT NOT NULL
);
