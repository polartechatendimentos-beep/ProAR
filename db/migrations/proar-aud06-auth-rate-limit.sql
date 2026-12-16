CREATE TABLE IF NOT EXISTS proar_auth_rate_limit (
 key text PRIMARY KEY CHECK (key ~ '^[0-9a-f]{64}$'),
 attempts integer NOT NULL CHECK (attempts BETWEEN 1 AND 31),
 window_ends_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS proar_auth_rate_limit_expiry_idx ON proar_auth_rate_limit(window_ends_at);
REVOKE ALL ON proar_auth_rate_limit FROM PUBLIC;
