-- Site feedback: the footer form and the optional line on the result screen.
-- No name, e-mail, IP or IP hash is stored. Deleted after CHATLOG_RETENTION_DAYS (30) by the daily cron, like debates.
CREATE TABLE IF NOT EXISTS feedback (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  ts        INTEGER NOT NULL,            -- UTC ms
  text      TEXT NOT NULL,               -- after the link/contact filter and swear masking, max 500 chars
  country   TEXT NOT NULL,               -- ISO code, 'XX' if unknown
  ref       TEXT NOT NULL,               -- cleaned ?ref= value, 'direct' if none
  source    TEXT NOT NULL,               -- 'footer' | 'result'
  debate_id TEXT                         -- room id of the debate just finished (result screen), else null
);
CREATE INDEX IF NOT EXISTS feedback_ts ON feedback (ts);
