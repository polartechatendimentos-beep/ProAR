-- V8: fila RPA externa de leitura. Nenhum navegador é iniciado pelo banco.
CREATE TABLE IF NOT EXISTS proar_rpa_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 company_id text NOT NULL,
 request_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind='pncp_public_probe'),
 status text NOT NULL DEFAULT 'awaiting_approval' CHECK(status IN ('awaiting_approval','queued','running','succeeded','failed','cancelled')),
 actor text NOT NULL,
 approved_by text,
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 3),
 next_at timestamptz NOT NULL DEFAULT now(),
 lease_until timestamptz,
 lease_token uuid,
 result jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(company_id,request_id)
);
CREATE INDEX IF NOT EXISTS proar_rpa_queue_idx ON proar_rpa_jobs(company_id,status,next_at,lease_until);
CREATE TABLE IF NOT EXISTS proar_rpa_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 company_id text NOT NULL,job_id uuid NOT NULL REFERENCES proar_rpa_jobs(id),
 status text NOT NULL,actor text NOT NULL,attempts integer NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION proar_rpa_audit_write() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO proar_rpa_audit(company_id,job_id,status,actor,attempts) VALUES(NEW.company_id,NEW.id,NEW.status,NEW.actor,NEW.attempts);
 RETURN NEW;
END;
$$;
CREATE OR REPLACE TRIGGER proar_rpa_job_audit AFTER INSERT OR UPDATE ON proar_rpa_jobs FOR EACH ROW EXECUTE FUNCTION proar_rpa_audit_write();
CREATE OR REPLACE FUNCTION proar_rpa_decide(p_company text,p_id uuid,p_decision text,p_actor text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 IF p_decision='approve' THEN
  UPDATE proar_rpa_jobs SET status='queued',approved_by=p_actor,actor=p_actor,next_at=now(),updated_at=now()
  WHERE id=p_id AND company_id=p_company AND status='awaiting_approval';
 ELSIF p_decision='cancel' THEN
  UPDATE proar_rpa_jobs SET status='cancelled',actor=p_actor,updated_at=now()
  WHERE id=p_id AND company_id=p_company AND status IN ('awaiting_approval','queued');
 ELSE RETURN false;
 END IF;
 RETURN FOUND;
END;
$$;
CREATE OR REPLACE FUNCTION proar_rpa_claim(p_company text)
RETURNS TABLE(job_id uuid,job_kind text,token uuid,attempt integer) LANGUAGE plpgsql AS $$
BEGIN
 UPDATE proar_rpa_jobs SET status='failed',lease_token=NULL,lease_until=NULL,actor='rpa-worker',result=jsonb_build_object('code','lease_expired'),updated_at=now()
 WHERE company_id=p_company AND status='running' AND lease_until<=now() AND attempts>=3;
 RETURN QUERY
 WITH candidate AS (
 SELECT j.id FROM proar_rpa_jobs j WHERE j.company_id=p_company AND j.approved_by IS NOT NULL AND j.attempts<3
 AND ((j.status='queued' AND j.next_at<=now()) OR (j.status='running' AND j.lease_until<=now()))
 ORDER BY j.next_at,j.id LIMIT 1 FOR UPDATE SKIP LOCKED
 )
 UPDATE proar_rpa_jobs j SET status='running',attempts=j.attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '2 minutes',actor='rpa-worker',updated_at=now()
 FROM candidate c WHERE j.id=c.id RETURNING j.id,j.kind,j.lease_token,j.attempts;
END;
$$;
CREATE OR REPLACE FUNCTION proar_rpa_finish(p_company text,p_id uuid,p_token uuid,p_success boolean,p_result jsonb) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 UPDATE proar_rpa_jobs SET status=CASE WHEN p_success THEN 'succeeded' WHEN attempts>=3 THEN 'failed' ELSE 'queued' END,
 result=p_result,lease_token=NULL,lease_until=NULL,next_at=now()+make_interval(mins=>attempts*2),actor='rpa-worker',updated_at=now()
 WHERE company_id=p_company AND id=p_id AND status='running' AND lease_token=p_token AND lease_until>now();
 RETURN FOUND;
END;
$$;
