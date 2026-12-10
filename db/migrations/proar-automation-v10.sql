-- V10: dossiês públicos de contratação, com versões imutáveis e revisão humana.
CREATE TABLE IF NOT EXISTS proar_rpa_dossiers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 company_id text NOT NULL, procurement_key text NOT NULL,
 cnpj text NOT NULL CHECK(cnpj ~ '^[0-9]{14}$'),
 year integer NOT NULL CHECK(year BETWEEN 2021 AND 2100),
 sequence integer NOT NULL CHECK(sequence>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(company_id,procurement_key)
);
CREATE TABLE IF NOT EXISTS proar_rpa_dossier_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dossier_id uuid NOT NULL REFERENCES proar_rpa_dossiers(id),
 company_id text NOT NULL, fingerprint text NOT NULL,
 payload jsonb NOT NULL, actor text NOT NULL, captured_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(dossier_id,fingerprint)
);
CREATE INDEX IF NOT EXISTS proar_rpa_dossier_versions_company ON proar_rpa_dossier_versions(company_id,captured_at DESC);
CREATE TABLE IF NOT EXISTS proar_rpa_dossier_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),version_id uuid NOT NULL REFERENCES proar_rpa_dossier_versions(id),
 company_id text NOT NULL,decision text NOT NULL CHECK(decision IN ('reviewed','rejected')),
 note text NOT NULL,actor text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(version_id)
);
CREATE OR REPLACE FUNCTION proar_rpa_capture_dossier(p_company text,p_cnpj text,p_year integer,p_seq integer,p_payload jsonb,p_actor text)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE did uuid;vid uuid;f text;
BEGIN
 IF p_cnpj !~ '^[0-9]{14}$' OR p_year NOT BETWEEN 2021 AND 2100 OR p_seq<=0 OR p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' THEN RETURN NULL; END IF;
 IF octet_length(p_payload::text)>200000 THEN RETURN NULL; END IF;
 INSERT INTO proar_rpa_dossiers(company_id,procurement_key,cnpj,year,sequence)
 VALUES(p_company,p_cnpj||'/'||p_year||'/'||p_seq,p_cnpj,p_year,p_seq) ON CONFLICT(company_id,procurement_key) DO NOTHING;
 SELECT id INTO did FROM proar_rpa_dossiers WHERE company_id=p_company AND procurement_key=p_cnpj||'/'||p_year||'/'||p_seq FOR UPDATE;
 f:=encode(sha256(convert_to(p_payload::text,'UTF8')),'hex');
 INSERT INTO proar_rpa_dossier_versions(dossier_id,company_id,fingerprint,payload,actor)
 VALUES(did,p_company,f,p_payload,p_actor) ON CONFLICT(dossier_id,fingerprint) DO NOTHING RETURNING id INTO vid;
 IF vid IS NULL THEN SELECT id INTO vid FROM proar_rpa_dossier_versions WHERE dossier_id=did AND fingerprint=f; END IF;
 RETURN vid;
END;
$$;
CREATE OR REPLACE FUNCTION proar_rpa_review_dossier(p_company text,p_version uuid,p_decision text,p_note text,p_actor text)
RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 IF p_decision NOT IN ('reviewed','rejected') OR length(btrim(coalesce(p_note,''))) NOT BETWEEN 5 AND 1000 THEN RETURN false; END IF;
 INSERT INTO proar_rpa_dossier_reviews(version_id,company_id,decision,note,actor)
 SELECT id,p_company,p_decision,btrim(p_note),p_actor FROM proar_rpa_dossier_versions WHERE id=p_version AND company_id=p_company
 ON CONFLICT(version_id) DO NOTHING;
 RETURN FOUND;
END;
$$;
