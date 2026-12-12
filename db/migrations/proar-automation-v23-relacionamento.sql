-- V23: manual follow-up decisions; never creates an outbound job.
CREATE TABLE IF NOT EXISTS proar_lifecycle_followup_events (
 company_id text NOT NULL, kind text NOT NULL CHECK(kind IN ('feedback','billing')), source_id text NOT NULL, customer_id text NOT NULL,
 revision integer NOT NULL CHECK(revision>0), request_id uuid NOT NULL,
 decision text NOT NULL CHECK(decision IN ('deferred','blocked','reviewed','open')),
 review_on date, actor text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((decision='deferred')=(review_on IS NOT NULL)),
 PRIMARY KEY(company_id,kind,source_id,revision), UNIQUE(company_id,request_id)
);
CREATE OR REPLACE FUNCTION proar_lifecycle_followup_decide(p_company text,p_kind text,p_source text,p_customer text,p_revision integer,p_request uuid,p_decision text,p_review date,p_actor text)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE prior record; existing record; today date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
 IF p_kind IS NULL OR p_kind NOT IN ('feedback','billing') OR p_decision IS NULL OR p_decision NOT IN ('deferred','blocked','reviewed','open') OR p_revision IS NULL OR p_revision<0 OR p_revision>=2147483647 OR p_request IS NULL OR nullif(btrim(p_actor),'') IS NULL OR ((p_decision='deferred') IS DISTINCT FROM (p_review IS NOT NULL)) OR (p_review IS NOT NULL AND (p_review<=today OR p_review>today+90)) THEN RETURN 'invalid'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(jsonb_build_array(p_company,p_kind,p_source)::text,0));
 SELECT * INTO existing FROM proar_lifecycle_followup_events WHERE company_id=p_company AND request_id=p_request;
 IF FOUND THEN
  IF existing.kind=p_kind AND existing.source_id=p_source AND existing.customer_id=p_customer AND existing.revision=p_revision+1 AND existing.decision=p_decision AND existing.review_on IS NOT DISTINCT FROM p_review AND existing.actor=p_actor THEN RETURN 'replay'; END IF;
  RETURN 'conflict';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM proar_lifecycle_candidates(p_company) c WHERE c.kind=p_kind AND c.source_id=p_source AND c.customer_id=p_customer AND c.eligible) THEN RETURN 'blocked'; END IF;
 SELECT * INTO prior FROM proar_lifecycle_followup_events WHERE company_id=p_company AND kind=p_kind AND source_id=p_source ORDER BY revision DESC LIMIT 1;
 IF FOUND THEN
  IF prior.customer_id IS DISTINCT FROM p_customer OR prior.revision<>p_revision THEN RETURN 'conflict'; END IF;
 ELSE
  IF p_revision<>0 OR p_decision='open' THEN RETURN 'conflict'; END IF;
 END IF;
 INSERT INTO proar_lifecycle_followup_events(company_id,kind,source_id,customer_id,revision,request_id,decision,review_on,actor)
 VALUES(p_company,p_kind,p_source,p_customer,p_revision+1,p_request,p_decision,p_review,p_actor) ON CONFLICT DO NOTHING;
 RETURN CASE WHEN FOUND THEN 'saved' ELSE 'conflict' END;
END;
$$;
CREATE OR REPLACE FUNCTION proar_lifecycle_followup_view(p_company text)
RETURNS TABLE(kind text,source_id text,customer_id text,revision integer,decision text,review_on date,updated_at timestamptz,contact_paused boolean)
LANGUAGE sql STABLE AS $$
 SELECT DISTINCT ON (e.kind,e.source_id) e.kind,e.source_id,e.customer_id,e.revision,e.decision,e.review_on,e.created_at,
 (e.customer_id IS DISTINCT FROM c.customer_id OR e.decision IN ('blocked','reviewed') OR (e.decision='deferred' AND e.review_on>(now() AT TIME ZONE 'America/Sao_Paulo')::date))
 FROM proar_lifecycle_followup_events e LEFT JOIN proar_lifecycle_candidates(p_company) c ON c.kind=e.kind AND c.source_id=e.source_id
 WHERE e.company_id=p_company ORDER BY e.kind,e.source_id,e.revision DESC
$$;
