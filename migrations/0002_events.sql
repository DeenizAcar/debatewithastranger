-- Visit / channel counters (fallback for Workers Analytics Engine, which the account cannot enable yet).
-- One row per Turkey-time day, event, channel (?ref=) and country; n counts occurrences. No personal data:
-- no IP, IP hash or user id. These rows are permanent: the 30-day chat log purge never touches this table.
CREATE TABLE IF NOT EXISTS events_daily (
  day      TEXT NOT NULL,              -- YYYY-MM-DD in Europe/Istanbul (UTC+3)
  event    TEXT NOT NULL,              -- page_view, queue_join, match, debate_finish, card_share, invite_*, report, ban
  ref      TEXT NOT NULL,              -- cleaned ?ref= value, 'direct' if none
  country  TEXT NOT NULL,              -- ISO code, 'XX' if unknown
  n        INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, event, ref, country)
);
