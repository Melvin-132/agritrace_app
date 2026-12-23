CREATE TABLE IF NOT EXISTS lots (
  id TEXT PRIMARY KEY,
  data_json TEXT NOT NULL,
  owner_uid TEXT NOT NULL,
  holder_uid TEXT NOT NULL,
  recipient_uid TEXT,
  recipient_email TEXT,
  version INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS lots_holder_uid_idx ON lots(holder_uid);

CREATE TABLE IF NOT EXISTS actors (
  uid TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trace_anchors (
  lot_id TEXT NOT NULL,
  record_id TEXT NOT NULL,
  record_hash TEXT NOT NULL UNIQUE,
  lot_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  transaction_hash TEXT NOT NULL,
  block_number INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (lot_id, record_id)
);
