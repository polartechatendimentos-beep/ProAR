-- V23: sandbox OAuth grants, single-use authorization requests, encrypted tokens.
CREATE TABLE IF NOT EXISTS proar_btg_oauth_requests (
 company_id text NOT NULL,state_hash text NOT NULL CHECK(state_hash ~ '^[a-f0-9]{64}$'),
 actor text NOT NULL, verifier_cipher text NOT NULL, expires_at timestamptz NOT NULL,
 PRIMARY KEY(company_id,state_hash)
);
CREATE TABLE IF NOT EXISTS proar_btg_oauth_tokens (
 company_id text PRIMARY KEY,bank_company text NOT NULL,client_id text NOT NULL,
 token_cipher text NOT NULL,expires_at timestamptz NOT NULL,actor text NOT NULL,updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE proar_btg_pix_sandbox ADD COLUMN IF NOT EXISTS qr_url text;
CREATE OR REPLACE FUNCTION proar_btg_oauth_consume(p_company text,p_hash text,p_actor text) RETURNS text LANGUAGE sql AS $$
 DELETE FROM proar_btg_oauth_requests WHERE company_id=p_company AND state_hash=p_hash AND actor=p_actor AND expires_at>now() RETURNING verifier_cipher
$$;
