-- V27: rotating refresh tokens for explicitly configured confidential sandbox apps.
ALTER TABLE proar_btg_oauth_tokens ADD COLUMN IF NOT EXISTS refresh_cipher text,
 ADD COLUMN IF NOT EXISTS refresh_until timestamptz,
 ADD COLUMN IF NOT EXISTS refresh_lease uuid,
 ADD COLUMN IF NOT EXISTS refresh_started_at timestamptz,
 ADD COLUMN IF NOT EXISTS refresh_status text;
CREATE OR REPLACE FUNCTION proar_btg_refresh_claim(p_company text,p_client text)
RETURNS TABLE(lease uuid,cipher text) LANGUAGE plpgsql AS $$
BEGIN
 -- A lost response may have rotated the token. Never automatically reuse it.
 UPDATE proar_btg_oauth_tokens SET refresh_cipher=NULL,refresh_until=NULL,refresh_lease=NULL,refresh_status='reauthorize'
 WHERE company_id=p_company AND client_id=p_client AND refresh_lease IS NOT NULL AND refresh_started_at<=now()-interval '2 minutes';
 RETURN QUERY UPDATE proar_btg_oauth_tokens t SET refresh_lease=gen_random_uuid(),refresh_started_at=clock_timestamp(),refresh_status='refreshing'
 WHERE t.company_id=p_company AND t.client_id=p_client AND t.bank_company='30306294000145'
 AND t.refresh_cipher IS NOT NULL AND t.refresh_until>now() AND t.refresh_lease IS NULL
 AND t.expires_at<=now()+interval '10 minutes'
 RETURNING t.refresh_lease,t.refresh_cipher;
END;
$$;
CREATE OR REPLACE FUNCTION proar_btg_refresh_finish(p_company text,p_client text,p_lease uuid,p_access text,p_refresh text,p_seconds integer)
RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 IF p_access IS NULL OR p_refresh IS NULL OR p_seconds IS NULL OR p_seconds NOT BETWEEN 60 AND 86400 THEN RETURN false; END IF;
 UPDATE proar_btg_oauth_tokens SET token_cipher=p_access,refresh_cipher=p_refresh,expires_at=now()+p_seconds*interval '1 second',refresh_until=now()+interval '10 days',refresh_lease=NULL,refresh_started_at=NULL,refresh_status='renewed',updated_at=now()
 WHERE company_id=p_company AND client_id=p_client AND refresh_lease=p_lease AND refresh_started_at>now()-interval '2 minutes';
 RETURN FOUND;
END;
$$;
CREATE OR REPLACE FUNCTION proar_btg_refresh_fail(p_company text,p_client text,p_lease uuid) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 UPDATE proar_btg_oauth_tokens SET refresh_cipher=NULL,refresh_until=NULL,refresh_lease=NULL,refresh_started_at=NULL,refresh_status='reauthorize',expires_at=least(expires_at,now()),updated_at=now()
 WHERE company_id=p_company AND client_id=p_client AND refresh_lease=p_lease;
 RETURN FOUND;
END;
$$;
