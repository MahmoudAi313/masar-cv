-- masar-cv usage counters (Cloudflare D1).
-- Totals are seeded with the numbers the site was already showing so the
-- public counter carries on instead of restarting: 72 visits, 15 analyses,
-- 11 WhatsApp clicks. Daily rows hold only increments from that point.
CREATE TABLE IF NOT EXISTS counters (
  name  TEXT PRIMARY KEY,
  value INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS daily (
  day     TEXT NOT NULL,
  metric  TEXT NOT NULL,
  source  TEXT NOT NULL,
  country TEXT NOT NULL,
  device  TEXT NOT NULL,
  count   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, metric, source, country, device)
);

-- One row per hashed visitor id per day. The id is random and lives only in
-- the visitor's browser; the server stores a SHA-256 hash of it.
CREATE TABLE IF NOT EXISTS visitors (
  day      TEXT NOT NULL,
  visitor  TEXT NOT NULL,
  analyzed INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, visitor)
);

-- 'visitors', 'returning' and 'analyzed' are starting points, not live
-- counters: the site was already showing 72 visits before this system ran, so
-- the visitor total starts from the same 72 instead of looking broken.
INSERT INTO counters (name, value) VALUES
  ('visits', 72),
  ('analyses', 15),
  ('wa', 11),
  ('visitors', 72),
  ('returning', 0),
  ('analyzed', 0)
ON CONFLICT(name) DO NOTHING;
