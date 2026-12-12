-- Phron schema. Idempotent: applied on every start.
CREATE TABLE IF NOT EXISTS wallets (
  address     TEXT PRIMARY KEY,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen   TIMESTAMPTZ NOT NULL DEFAULT now(),
  email       TEXT,
  email_weekly BOOLEAN NOT NULL DEFAULT TRUE,
  email_alerts BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS rules (
  wallet     TEXT PRIMARY KEY REFERENCES wallets(address) ON DELETE CASCADE,
  preset     TEXT NOT NULL DEFAULT 'balanced',
  params     JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- one row per wallet/day/token; written by the daily job (UTC date)
CREATE TABLE IF NOT EXISTS snapshots (
  wallet      TEXT NOT NULL REFERENCES wallets(address) ON DELETE CASCADE,
  day         DATE NOT NULL,
  token       TEXT NOT NULL,
  symbol      TEXT,
  balance     DOUBLE PRECISION NOT NULL,
  price_usd   DOUBLE PRECISION,
  value_usd   DOUBLE PRECISION,
  reserve_usd DOUBLE PRECISION,
  PRIMARY KEY (wallet, day, token)
);

CREATE TABLE IF NOT EXISTS rule_checks (
  wallet   TEXT NOT NULL REFERENCES wallets(address) ON DELETE CASCADE,
  day      DATE NOT NULL,
  rule     TEXT NOT NULL,
  token    TEXT NOT NULL DEFAULT '',
  ring     TEXT NOT NULL,
  status   TEXT NOT NULL,
  value    DOUBLE PRECISION,
  lim      DOUBLE PRECISION NOT NULL,
  PRIMARY KEY (wallet, day, rule, token)
);

CREATE TABLE IF NOT EXISTS events (
  id         BIGSERIAL PRIMARY KEY,
  wallet     TEXT NOT NULL REFERENCES wallets(address) ON DELETE CASCADE,
  ts         TIMESTAMPTZ NOT NULL,
  type       TEXT NOT NULL,
  rule       TEXT NOT NULL DEFAULT '',
  token      TEXT NOT NULL DEFAULT '',
  summary    JSONB NOT NULL,
  evidence_tx TEXT[] NOT NULL DEFAULT '{}',
  UNIQUE (wallet, type, rule, token, ts)
);

CREATE TABLE IF NOT EXISTS reports (
  wallet     TEXT NOT NULL REFERENCES wallets(address) ON DELETE CASCADE,
  week_start DATE NOT NULL,
  metrics    JSONB NOT NULL,
  narration  TEXT NOT NULL,
  narration_source TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (wallet, week_start)
);

CREATE TABLE IF NOT EXISTS outbox (
  id         BIGSERIAL PRIMARY KEY,
  wallet     TEXT NOT NULL REFERENCES wallets(address) ON DELETE CASCADE,
  kind       TEXT NOT NULL,          -- 'weekly' | 'alert' | 'test'
  day        DATE NOT NULL,
  to_email   TEXT NOT NULL,
  subject    TEXT NOT NULL,
  body       TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'queued', -- queued | sent | dry_run | failed
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (wallet, kind, day)         -- at most one alert (and one weekly) per day
);

CREATE TABLE IF NOT EXISTS auth_nonces (
  nonce      TEXT PRIMARY KEY,
  address    TEXT NOT NULL,
  message    TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);

-- rules carry the UTC day they came into force, so a past day is always scored by the set that applied then
CREATE TABLE IF NOT EXISTS rules_history (
  wallet         TEXT NOT NULL REFERENCES wallets(address) ON DELETE CASCADE,
  effective_from DATE NOT NULL,
  params         JSONB NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (wallet, effective_from)
);

-- a rulebook the person wrote to Solana themselves: the hash of their rules in a memo, signed by their wallet
CREATE TABLE IF NOT EXISTS rule_commits (
  wallet       TEXT NOT NULL REFERENCES wallets(address) ON DELETE CASCADE,
  signature    TEXT NOT NULL,
  rules_hash   TEXT NOT NULL,
  committed_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (wallet, signature)
);

-- alerts are opt-in. Databases made before that had them on by default: fix the default, and switch off for anyone
-- who never gave an email (they never chose it; nothing could have been sent)
ALTER TABLE wallets ALTER COLUMN email_alerts SET DEFAULT FALSE;
UPDATE wallets SET email_alerts = FALSE WHERE email IS NULL AND email_alerts;
