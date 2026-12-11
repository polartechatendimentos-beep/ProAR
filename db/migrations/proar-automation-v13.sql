-- V13: sugestões de IA isoladas das decisões humanas e central de conferência de certidões.
CREATE TABLE IF NOT EXISTS proar_rpa_requirement_ai (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id text NOT NULL,
 report_id uuid NOT NULL REFERENCES proar_rpa_requirements(id),
 result jsonb NOT NULL,actor text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(report_id)
);
CREATE OR REPLACE FUNCTION proar_rpa_save_ai(p_company text,p_report uuid,p_result jsonb,p_actor text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE aid uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM proar_rpa_requirements WHERE company_id=p_company AND id=p_report) OR jsonb_typeof(p_result->'items') IS DISTINCT FROM 'array' OR octet_length(p_result::text)>60000 THEN RETURN NULL; END IF;
 IF jsonb_array_length(p_result->'items')>20 THEN RETURN NULL; END IF;
 INSERT INTO proar_rpa_requirement_ai(company_id,report_id,result,actor) VALUES(p_company,p_report,p_result,p_actor)
 ON CONFLICT(report_id) DO NOTHING RETURNING id INTO aid;
 IF aid IS NULL THEN SELECT id INTO aid FROM proar_rpa_requirement_ai WHERE company_id=p_company AND report_id=p_report; END IF;
 RETURN aid;
END;
$$;
CREATE TABLE IF NOT EXISTS proar_certificate_checks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id text NOT NULL,
 category text NOT NULL CHECK(category IN ('CND Federal','CND Estadual','CND Municipal','FGTS','Trabalhista','CREA / CFT')),
 document_id text NOT NULL,
 outcome text NOT NULL CHECK(outcome IN ('confirmed','divergent','unavailable')),
 note text NOT NULL, actor text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS proar_certificate_checks_company_idx ON proar_certificate_checks(company_id,created_at DESC);
CREATE OR REPLACE FUNCTION proar_certificate_candidates(p_company text)
RETURNS TABLE(document_id text,category text,title text,valid_until date,review text,sha256 text) LANGUAGE sql STABLE AS $$
 SELECT payload->>'id',payload->>'category',left(coalesce(payload->>'name','Documento'),200),
 proar_automation_date(payload->>'validUntil'),payload->>'review',payload->>'sha256'
 FROM proar_state WHERE id LIKE 'bidding-doc-v1:%' AND payload->>'companyId'=p_company AND payload->>'uploaded'='true'
 AND payload->>'sha256' ~ '^[a-f0-9]{64}$' AND nullif(payload->>'id','') IS NOT NULL
 AND payload->>'category' IN ('CND Federal','CND Estadual','CND Municipal','FGTS','Trabalhista','CREA / CFT')
$$;
ALTER TABLE proar_certificate_checks ADD COLUMN IF NOT EXISTS document_sha256 text;
CREATE OR REPLACE FUNCTION proar_certificate_record_check(p_company text,p_doc text,p_sha text,p_outcome text,p_note text,p_actor text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 IF p_outcome NOT IN ('confirmed','divergent','unavailable') OR length(btrim(coalesce(p_note,''))) NOT BETWEEN 5 AND 1000 OR p_sha !~ '^[a-f0-9]{64}$' THEN RETURN false; END IF;
 INSERT INTO proar_certificate_checks(company_id,category,document_id,document_sha256,outcome,note,actor)
 SELECT p_company,c.category,c.document_id,c.sha256,p_outcome,btrim(p_note),p_actor FROM proar_certificate_candidates(p_company) c WHERE c.document_id=p_doc AND c.sha256=p_sha LIMIT 1;
 RETURN FOUND;
END;
$$;
