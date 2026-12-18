CREATE TABLE IF NOT EXISTS proar_auth_audit_hourly (
 hour_utc timestamptz NOT NULL,
 tenant_key text NOT NULL CHECK (tenant_key ~ '^[0-9a-f]{64}$'),
 outcome text NOT NULL CHECK (outcome IN ('success','invalid','denied','limited','unavailable','invalid_request')),
 total bigint NOT NULL CHECK (total > 0),
 PRIMARY KEY (hour_utc, tenant_key, outcome)
);
REVOKE ALL ON proar_auth_audit_hourly FROM PUBLIC;
