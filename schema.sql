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

CREATE TABLE IF NOT EXISTS party_games (
  league_id TEXT PRIMARY KEY,
  host_id TEXT NOT NULL,
  status TEXT NOT NULL,
  settings TEXT NOT NULL,
  round INTEGER NOT NULL,
  seed INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS party_scores (
  league_id TEXT NOT NULL,
  round INTEGER NOT NULL,
  player_id TEXT NOT NULL,
  score INTEGER NOT NULL,
  hits INTEGER NOT NULL,
  n INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (league_id, round, player_id)
);
