-- Solid Ground initial schema. Public wallet addresses only — never private keys.
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL, password_hash TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS watchlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, symbols TEXT[] NOT NULL DEFAULT '{}', created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS drawings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL, payload JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS algorithm_state (
  user_id UUID REFERENCES users(id) ON DELETE CASCADE, algorithm_id TEXT NOT NULL,
  parameters JSONB NOT NULL DEFAULT '{}', weight DOUBLE PRECISION NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id, algorithm_id)
);
CREATE TABLE IF NOT EXISTS paper_log (
  id BIGSERIAL PRIMARY KEY, user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL, side TEXT NOT NULL, quantity DOUBLE PRECISION NOT NULL,
  price DOUBLE PRECISION NOT NULL, fee DOUBLE PRECISION NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, condition JSONB NOT NULL, active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS wallet_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  address TEXT NOT NULL CHECK (address ~ '^0x[0-9a-fA-F]{40}$'), label TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE (user_id, address)
);
CREATE TABLE IF NOT EXISTS signal_snapshots (
  id BIGSERIAL PRIMARY KEY, symbol TEXT NOT NULL, algorithm_id TEXT NOT NULL,
  score DOUBLE PRECISION NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
