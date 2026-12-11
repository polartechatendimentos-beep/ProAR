-- V11: anexos oficiais separados das evidências de habilitação da empresa.
CREATE TABLE IF NOT EXISTS proar_rpa_dossier_files (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 company_id text NOT NULL,
 version_id uuid NOT NULL REFERENCES proar_rpa_dossier_versions(id),
 document_sequence integer NOT NULL CHECK(document_sequence>0),
 sha256 text NOT NULL CHECK(sha256 ~ '^[a-f0-9]{64}$'),
 size_bytes integer NOT NULL CHECK(size_bytes BETWEEN 5 AND 10485760),
 pathname text NOT NULL,
 actor text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(version_id,document_sequence,sha256)
);
CREATE INDEX IF NOT EXISTS proar_rpa_dossier_files_company ON proar_rpa_dossier_files(company_id,version_id,document_sequence);
CREATE OR REPLACE FUNCTION proar_rpa_register_file(p_company text,p_version uuid,p_seq integer,p_sha text,p_size integer,p_path text,p_actor text)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE fid uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM proar_rpa_dossier_versions v CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(v.payload->'documents')='array' THEN v.payload->'documents' ELSE '[]'::jsonb END) d WHERE v.id=p_version AND v.company_id=p_company AND d->>'sequence'=p_seq::text) THEN RETURN NULL; END IF;
 IF p_sha !~ '^[a-f0-9]{64}$' OR p_size NOT BETWEEN 5 AND 10485760 OR p_path IS DISTINCT FROM 'proar-private/dossiers/'||encode(sha256(convert_to(p_company,'UTF8')),'hex')||'/'||p_version||'/'||p_seq||'/'||p_sha||'.pdf' THEN RETURN NULL; END IF;
 INSERT INTO proar_rpa_dossier_files(company_id,version_id,document_sequence,sha256,size_bytes,pathname,actor)
 VALUES(p_company,p_version,p_seq,p_sha,p_size,p_path,p_actor) ON CONFLICT(version_id,document_sequence,sha256) DO NOTHING RETURNING id INTO fid;
 IF fid IS NULL THEN SELECT id INTO fid FROM proar_rpa_dossier_files WHERE company_id=p_company AND version_id=p_version AND document_sequence=p_seq AND sha256=p_sha; END IF;
 RETURN fid;
END;
$$;
