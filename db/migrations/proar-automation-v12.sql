-- V12: matriz de referências do edital, com decisões humanas imutáveis.
CREATE TABLE IF NOT EXISTS proar_rpa_requirements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id text NOT NULL,
 file_id uuid NOT NULL REFERENCES proar_rpa_dossier_files(id),text_hash text NOT NULL CHECK(text_hash ~ '^[a-f0-9]{64}$'),
 report jsonb NOT NULL,actor text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(file_id,text_hash)
);
CREATE INDEX IF NOT EXISTS proar_rpa_requirements_company_idx ON proar_rpa_requirements(company_id,file_id,created_at DESC);
CREATE TABLE IF NOT EXISTS proar_rpa_requirement_decisions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id text NOT NULL,
 report_id uuid NOT NULL REFERENCES proar_rpa_requirements(id),item_no integer NOT NULL CHECK(item_no BETWEEN 0 AND 119),
 decision text NOT NULL CHECK(decision IN ('applicable','not_applicable','needs_review')),
 note text NOT NULL,actor text NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS proar_rpa_requirement_decisions_idx ON proar_rpa_requirement_decisions(company_id,report_id,item_no,created_at DESC,id);
CREATE OR REPLACE FUNCTION proar_rpa_save_requirements(p_company text,p_file uuid,p_hash text,p_report jsonb,p_actor text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE rid uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM proar_rpa_dossier_files WHERE company_id=p_company AND id=p_file) OR p_hash !~ '^[a-f0-9]{64}$' OR p_report IS NULL OR jsonb_typeof(p_report->'items') IS DISTINCT FROM 'array' OR octet_length(p_report::text)>150000 THEN RETURN NULL; END IF;
 IF jsonb_array_length(p_report->'items')>120 THEN RETURN NULL; END IF;
 INSERT INTO proar_rpa_requirements(company_id,file_id,text_hash,report,actor) VALUES(p_company,p_file,p_hash,p_report,p_actor)
 ON CONFLICT(file_id,text_hash) DO NOTHING RETURNING id INTO rid;
 IF rid IS NULL THEN SELECT id INTO rid FROM proar_rpa_requirements WHERE company_id=p_company AND file_id=p_file AND text_hash=p_hash; END IF;
 RETURN rid;
END;
$$;
CREATE OR REPLACE FUNCTION proar_rpa_decide_requirement(p_company text,p_report uuid,p_item integer,p_decision text,p_note text,p_actor text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 IF p_item<0 OR p_decision NOT IN ('applicable','not_applicable','needs_review') OR length(btrim(coalesce(p_note,''))) NOT BETWEEN 5 AND 1000 THEN RETURN false; END IF;
 INSERT INTO proar_rpa_requirement_decisions(company_id,report_id,item_no,decision,note,actor)
 SELECT p_company,id,p_item,p_decision,btrim(p_note),p_actor FROM proar_rpa_requirements
 WHERE company_id=p_company AND id=p_report AND p_item<jsonb_array_length(report->'items');
 RETURN FOUND;
END;
$$;
-- Only aggregate the company's documents; a category match is not proof of compliance.
CREATE OR REPLACE FUNCTION proar_rpa_document_inventory(p_company text)
RETURNS TABLE(category text,received bigint,reviewed_current bigint) LANGUAGE sql STABLE AS $$
 SELECT payload->>'category',count(*),count(*) FILTER(WHERE payload->>'review'='approved' AND
 (payload->>'noExpiry'='true' OR proar_automation_date(payload->>'validUntil') >= (now() AT TIME ZONE 'America/Sao_Paulo')::date))
 FROM proar_state WHERE id LIKE 'bidding-doc-v1:%' AND payload->>'companyId'=p_company AND payload->>'uploaded'='true'
 AND payload->>'sha256' ~ '^[a-f0-9]{64}$' AND nullif(payload->>'category','') IS NOT NULL
 -- Do not count documents bound to a different procurement as reusable evidence.
 AND coalesce(payload->>'tenderId','')=''
 GROUP BY payload->>'category'
$$;
