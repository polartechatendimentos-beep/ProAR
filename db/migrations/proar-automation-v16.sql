-- V16: optional sequential RPA batches, backwards compatible with independent batches.
ALTER TABLE proar_rpa_templates ADD COLUMN IF NOT EXISTS execution_mode text NOT NULL DEFAULT 'independent' CHECK(execution_mode IN ('independent','sequential'));
ALTER TABLE proar_rpa_batches ADD COLUMN IF NOT EXISTS execution_mode text NOT NULL DEFAULT 'independent' CHECK(execution_mode IN ('independent','sequential'));
CREATE OR REPLACE FUNCTION proar_rpa_template_create_mode(p_company text,p_name text,p_steps jsonb,p_mode text,p_actor text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE tid uuid;
BEGIN
 IF p_mode IS NULL OR p_mode NOT IN ('independent','sequential') THEN RETURN NULL; END IF;
 tid:=proar_rpa_template_create(p_company,p_name,p_steps,p_actor);
 IF tid IS NOT NULL THEN UPDATE proar_rpa_templates SET execution_mode=p_mode WHERE id=tid AND company_id=p_company; END IF;
 RETURN tid;
END;
$$;
CREATE OR REPLACE FUNCTION proar_rpa_template_enqueue(p_company text,p_template uuid,p_request uuid,p_actor text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE bid uuid; plan jsonb; mode text;
BEGIN
 SELECT id INTO bid FROM proar_rpa_batches WHERE company_id=p_company AND request_id=p_request;
 IF bid IS NOT NULL THEN RETURN bid; END IF;
 SELECT steps,execution_mode INTO plan,mode FROM proar_rpa_templates WHERE company_id=p_company AND id=p_template;
 IF NOT FOUND THEN RETURN NULL; END IF;
 INSERT INTO proar_rpa_batches(company_id,template_id,request_id,actor,execution_mode) VALUES(p_company,p_template,p_request,p_actor,mode)
 ON CONFLICT(company_id,request_id) DO NOTHING RETURNING id INTO bid;
 IF bid IS NULL THEN SELECT id INTO bid FROM proar_rpa_batches WHERE company_id=p_company AND request_id=p_request; RETURN bid; END IF;
 INSERT INTO proar_rpa_jobs(company_id,request_id,kind,actor,batch_id,batch_step)
 SELECT p_company,gen_random_uuid(),s.kind,p_actor,bid,s.n::int FROM jsonb_array_elements_text(plan) WITH ORDINALITY s(kind,n);
 RETURN bid;
END;
$$;
CREATE OR REPLACE FUNCTION proar_rpa_sequence_abort() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.batch_id IS NULL OR NEW.status NOT IN ('failed','cancelled') OR OLD.status=NEW.status OR coalesce(NEW.result->>'code','')='previous_step_failed' THEN RETURN NEW; END IF;
 IF EXISTS(SELECT 1 FROM proar_rpa_batches b WHERE b.id=NEW.batch_id AND b.company_id=NEW.company_id AND b.execution_mode='sequential') THEN
  UPDATE proar_rpa_jobs SET status='cancelled',actor='rpa-sequence',result=jsonb_build_object('code','previous_step_failed','previousStep',NEW.batch_step),updated_at=now()
  WHERE company_id=NEW.company_id AND batch_id=NEW.batch_id AND batch_step>NEW.batch_step AND status IN ('awaiting_approval','queued');
 END IF;
 RETURN NEW;
END;
$$;
CREATE OR REPLACE TRIGGER proar_rpa_sequence_abort_trigger AFTER UPDATE OF status ON proar_rpa_jobs FOR EACH ROW EXECUTE FUNCTION proar_rpa_sequence_abort();
CREATE OR REPLACE FUNCTION proar_rpa_claim(p_company text)
RETURNS TABLE(job_id uuid,job_kind text,token uuid,attempt integer) LANGUAGE plpgsql AS $$
BEGIN
 UPDATE proar_rpa_jobs SET status='failed',lease_token=NULL,lease_until=NULL,actor='rpa-worker',result=jsonb_build_object('code','lease_expired'),updated_at=now()
 WHERE company_id=p_company AND status='running' AND lease_until<=now() AND attempts>=3;
 RETURN QUERY
 WITH candidate AS (
 SELECT j.id FROM proar_rpa_jobs j WHERE j.company_id=p_company AND j.approved_by IS NOT NULL AND j.attempts<3
 AND ((j.status='queued' AND j.next_at<=now()) OR (j.status='running' AND j.lease_until<=now()))
 AND NOT EXISTS (
  SELECT 1 FROM proar_rpa_batches b JOIN proar_rpa_jobs previous ON previous.batch_id=b.id AND previous.company_id=b.company_id
  WHERE b.id=j.batch_id AND b.company_id=j.company_id AND b.execution_mode='sequential'
  AND previous.batch_step<j.batch_step AND previous.status<>'succeeded'
 )
 ORDER BY j.next_at,j.id LIMIT 1 FOR UPDATE OF j SKIP LOCKED
 )
 UPDATE proar_rpa_jobs j SET status='running',attempts=j.attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '2 minutes',actor='rpa-worker',updated_at=now()
 FROM candidate c WHERE j.id=c.id RETURNING j.id,j.kind,j.lease_token,j.attempts;
END;
$$;
CREATE OR REPLACE FUNCTION proar_rpa_waiting_predecessor(p_company text,p_job uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM proar_rpa_jobs j JOIN proar_rpa_batches b ON b.id=j.batch_id AND b.company_id=j.company_id JOIN proar_rpa_jobs previous ON previous.batch_id=b.id AND previous.company_id=b.company_id
 WHERE j.company_id=p_company AND j.id=p_job AND b.execution_mode='sequential' AND j.status IN ('awaiting_approval','queued') AND previous.batch_step<j.batch_step AND previous.status<>'succeeded')
$$;
