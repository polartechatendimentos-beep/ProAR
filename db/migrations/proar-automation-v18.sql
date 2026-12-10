-- V18: explicit recovery of failed read-only jobs, and batch reconciliation preview.
CREATE TABLE IF NOT EXISTS proar_rpa_recoveries (
 company_id text NOT NULL, original_id uuid NOT NULL REFERENCES proar_rpa_jobs(id),
 replacement_id uuid NOT NULL REFERENCES proar_rpa_jobs(id),
 reason text NOT NULL, actor text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(company_id,original_id), UNIQUE(replacement_id)
);
CREATE OR REPLACE FUNCTION proar_rpa_recover(p_company text,p_original uuid,p_reason text,p_actor text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE j record; replacement uuid;
BEGIN
 IF length(btrim(coalesce(p_reason,''))) NOT BETWEEN 5 AND 1000 THEN RETURN NULL; END IF;
 SELECT * INTO j FROM proar_rpa_jobs WHERE id=p_original AND company_id=p_company FOR UPDATE;
 IF NOT FOUND OR j.status<>'failed' OR j.kind NOT IN ('pncp_public_probe','bll_public_probe') THEN RETURN NULL; END IF;
 IF EXISTS(SELECT 1 FROM proar_rpa_batches b WHERE b.id=j.batch_id AND b.company_id=p_company AND b.execution_mode='sequential') THEN RETURN NULL; END IF;
 SELECT replacement_id INTO replacement FROM proar_rpa_recoveries WHERE company_id=p_company AND original_id=p_original;
 IF replacement IS NOT NULL THEN RETURN replacement; END IF;
 -- Never repeat an entire chain automatically; no recovery of a previous recovery.
 IF EXISTS(SELECT 1 FROM proar_rpa_recoveries WHERE company_id=p_company AND replacement_id=p_original) THEN RETURN NULL; END IF;
 INSERT INTO proar_rpa_jobs(company_id,request_id,kind,actor) VALUES(p_company,gen_random_uuid(),j.kind,p_actor) RETURNING id INTO replacement;
 INSERT INTO proar_rpa_recoveries(company_id,original_id,replacement_id,reason,actor) VALUES(p_company,p_original,replacement,btrim(p_reason),p_actor);
 RETURN replacement;
END;
$$;
CREATE OR REPLACE FUNCTION proar_bank_batch_preview(p_company text,p_account text,p_rows jsonb)
RETURNS TABLE(line_no integer,candidates jsonb) LANGUAGE sql STABLE AS $$
 SELECT r.n::int,coalesce((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.movement_date,m.movement_id) FROM
 (SELECT movement_id,title,movement_date,amount FROM proar_bank_candidates(p_company,p_account,proar_automation_date(r.item->>'date'),CASE WHEN jsonb_typeof(r.item->'amount')='number' THEN (r.item->>'amount')::numeric ELSE NULL END) LIMIT 51) m),'[]'::jsonb)
 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_rows)='array' THEN p_rows ELSE '[]'::jsonb END) WITH ORDINALITY r(item,n)
 WHERE r.n<=100 AND EXISTS(SELECT 1 FROM proar_state s CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.payload->'moduleRecords'->'Contas financeiras')='array' THEN s.payload->'moduleRecords'->'Contas financeiras' ELSE '[]'::jsonb END) a WHERE s.id=p_company AND coalesce(s.payload->>'_companyId',p_company)=p_company AND a->>'id'=p_account)
 ORDER BY r.n
$$;
