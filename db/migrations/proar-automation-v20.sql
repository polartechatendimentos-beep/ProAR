-- V20: explicit additional AI batches, preserving the original analysis at offset zero.
CREATE TABLE IF NOT EXISTS proar_rpa_requirement_ai_batches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id text NOT NULL,report_id uuid NOT NULL REFERENCES proar_rpa_requirements(id),
 batch_start integer NOT NULL CHECK(batch_start IN (20,40,60,80,100)),result jsonb NOT NULL,actor text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(report_id,batch_start)
);
CREATE OR REPLACE FUNCTION proar_rpa_save_ai_batch(p_company text,p_report uuid,p_start integer,p_result jsonb,p_actor text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE aid uuid; n integer;
BEGIN
 SELECT jsonb_array_length(report->'items') INTO n FROM proar_rpa_requirements WHERE id=p_report AND company_id=p_company;
 IF NOT FOUND OR p_start NOT IN (20,40,60,80,100) OR p_start>=n OR jsonb_typeof(p_result->'items') IS DISTINCT FROM 'array' OR octet_length(p_result::text)>60000 THEN RETURN NULL; END IF;
 IF jsonb_array_length(p_result->'items')>least(20,n-p_start) OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_result->'items') i WHERE CASE WHEN (i->>'itemNo') ~ '^[0-9]{1,3}$' THEN (i->>'itemNo')::int NOT BETWEEN p_start AND least(p_start+19,n-1) ELSE true END) THEN RETURN NULL; END IF;
 INSERT INTO proar_rpa_requirement_ai_batches(company_id,report_id,batch_start,result,actor) VALUES(p_company,p_report,p_start,p_result,p_actor)
 ON CONFLICT(report_id,batch_start) DO NOTHING RETURNING id INTO aid;
 IF aid IS NULL THEN SELECT id INTO aid FROM proar_rpa_requirement_ai_batches WHERE company_id=p_company AND report_id=p_report AND batch_start=p_start; END IF;
 RETURN aid;
END;
$$;
