-- Chat log: one row per debate that reached the debate phase, one row per message.
-- No IP, IP hash, gender or ref is stored. Times are UTC milliseconds since the epoch.
CREATE TABLE IF NOT EXISTS debates (
  id          TEXT PRIMARY KEY,          -- room id
  started_at  INTEGER NOT NULL,          -- when the debate phase began (UTC ms)
  mode        TEXT NOT NULL,             -- 'match' | 'invite'
  topic       TEXT NOT NULL,
  side0       TEXT NOT NULL,             -- 'agree' | 'disagree'
  side1       TEXT NOT NULL,
  country0    TEXT NOT NULL,             -- ISO code, 'XX' if unknown
  country1    TEXT NOT NULL,
  ended_at    INTEGER,                   -- when the debate phase ended
  end_reason  TEXT,                      -- 'time' | 'skip' | 'left'
  ended_by    INTEGER,                   -- slot that skipped/left (null for 'time')
  outcome0    TEXT,                      -- 'win' | 'lose' | 'draw' | 'disagree' | null (no result)
  outcome1    TEXT,
  reported0   INTEGER NOT NULL DEFAULT 0, -- slot 0 pressed Report
  reported1   INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS debates_started ON debates (started_at);

CREATE TABLE IF NOT EXISTS messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  debate_id  TEXT NOT NULL,
  ts         INTEGER NOT NULL,           -- UTC ms
  slot       INTEGER NOT NULL,           -- 0 or 1, matches side0/side1
  text       TEXT NOT NULL               -- as delivered (after the contact filter and swear masking)
);
CREATE INDEX IF NOT EXISTS messages_debate ON messages (debate_id, ts);
CREATE INDEX IF NOT EXISTS messages_ts ON messages (ts);
