-- V25: opt-in, bounded sandbox read-only polling. Never creates charges or settles titles.
ALTER TABLE proar_btg_pix_sandbox ADD COLUMN IF NOT EXISTS poll_enabled boolean NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS poll_attempts integer NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS poll_failures integer NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS poll_next_at timestamptz, ADD COLUMN IF NOT EXISTS poll_lease uuid, ADD COLUMN IF NOT EXISTS poll_lease_until timestamptz, ADD COLUMN IF NOT EXISTS poll_last_at timestamptz, ADD COLUMN IF NOT EXISTS poll_result text;
CREATE OR REPLACE FUNCTION proar_btg_poll_enable(p_company text,p_id uuid,p_enabled boolean) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 UPDATE proar_btg_pix_sandbox SET poll_enabled=p_enabled,poll_next_at=CASE WHEN p_enabled THEN now() ELSE NULL END,poll_lease=NULL,poll_lease_until=NULL,poll_result=CASE WHEN p_enabled THEN 'scheduled' ELSE 'paused' END
 WHERE company_id=p_company AND id=p_id AND p_enabled IS NOT NULL AND status IN ('active','review') AND bank_company='30306294000145' AND tx_id IS NOT NULL AND location_id IS NOT NULL AND bank_id IS NOT NULL
 AND (NOT p_enabled OR (poll_attempts<12 AND poll_failures<3 AND created_at>now()-interval '2 hours'));
 RETURN FOUND;
END;
$$;
CREATE OR REPLACE FUNCTION proar_btg_poll_claim(p_company text) RETURNS TABLE(charge_id uuid,lease uuid,bank_company text,bank_id text,tx_id text,location_id text,amount_cents bigint) LANGUAGE plpgsql AS $$
BEGIN
 UPDATE proar_btg_pix_sandbox s SET poll_enabled=false,poll_result='limit',poll_next_at=NULL,poll_lease=NULL,poll_lease_until=NULL
 WHERE s.company_id=p_company AND s.poll_enabled AND (s.status NOT IN ('active','review') OR s.poll_attempts>=12 OR s.poll_failures>=3 OR s.created_at<=now()-interval '2 hours') AND (s.poll_lease_until IS NULL OR s.poll_lease_until<=now());
 RETURN QUERY WITH candidate AS (
 SELECT s.id FROM proar_btg_pix_sandbox s WHERE s.company_id=p_company AND s.bank_company='30306294000145' AND s.poll_enabled AND s.status IN ('active','review')
 AND s.poll_attempts<12 AND s.poll_failures<3 AND s.created_at>now()-interval '2 hours' AND s.poll_next_at<=now()
 AND (s.poll_lease_until IS NULL OR s.poll_lease_until<=now()) AND s.bank_id IS NOT NULL AND s.tx_id IS NOT NULL AND s.location_id IS NOT NULL
 ORDER BY s.poll_next_at,s.id LIMIT 1 FOR UPDATE SKIP LOCKED
 ) UPDATE proar_btg_pix_sandbox s SET poll_attempts=s.poll_attempts+1,poll_lease=gen_random_uuid(),poll_lease_until=now()+interval '90 seconds',poll_result='checking'
 FROM candidate c WHERE s.id=c.id RETURNING s.id,s.poll_lease,s.bank_company,s.bank_id,s.tx_id,s.location_id,s.amount_cents;
END;
$$;
CREATE OR REPLACE FUNCTION proar_btg_poll_finish(p_company text,p_id uuid,p_lease uuid,p_outcome text,p_e2e text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE r record; accepted boolean;
BEGIN
 IF p_outcome IS NULL OR p_outcome NOT IN ('active','paid','review','error') THEN RETURN false; END IF;
 SELECT * INTO r FROM proar_btg_pix_sandbox WHERE company_id=p_company AND id=p_id AND poll_lease=p_lease AND poll_enabled AND poll_lease_until>now() FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF r.status NOT IN ('active','review') THEN
 UPDATE proar_btg_pix_sandbox SET poll_enabled=false,poll_lease=NULL,poll_lease_until=NULL,poll_result='closed',poll_next_at=NULL WHERE id=p_id; RETURN false;
 END IF;
 IF p_outcome<>'error' THEN
  BEGIN accepted:=proar_btg_pix_observe(p_company,p_id,r.bank_company,r.tx_id,r.amount_cents,p_outcome,p_e2e);
  EXCEPTION WHEN unique_violation THEN accepted:=false; END;
  IF NOT coalesce(accepted,false) THEN p_outcome:='error'; END IF;
 END IF;
 UPDATE proar_btg_pix_sandbox SET poll_last_at=now(),poll_result=p_outcome,poll_failures=CASE WHEN p_outcome='error' THEN poll_failures+1 ELSE 0 END,
 poll_enabled=p_outcome<>'paid' AND poll_attempts<12 AND NOT (p_outcome='error' AND poll_failures+1>=3) AND created_at>now()-interval '2 hours',
 poll_next_at=CASE WHEN p_outcome='paid' OR poll_attempts>=12 OR (p_outcome='error' AND poll_failures+1>=3) OR created_at<=now()-interval '2 hours' THEN NULL ELSE now()+CASE WHEN p_outcome='error' THEN interval '10 minutes' ELSE interval '5 minutes' END END,
 poll_lease=NULL,poll_lease_until=NULL WHERE id=p_id AND company_id=p_company;
 RETURN true;
END;
$$;
