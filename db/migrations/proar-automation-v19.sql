-- V19: shared document index and human-defined retention review, no deletion.
CREATE TABLE IF NOT EXISTS proar_ged_classification (
 company_id text NOT NULL,source_kind text NOT NULL CHECK(source_kind IN ('contract','dossier')),
 file_id uuid NOT NULL,category text NOT NULL CHECK(category IN ('contract','amendment','proof','notice','attachment','other')),
 review_date date,hold boolean NOT NULL DEFAULT false,note text NOT NULL,actor text NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),revision integer NOT NULL DEFAULT 1,
 PRIMARY KEY(company_id,source_kind,file_id)
);
CREATE TABLE IF NOT EXISTS proar_ged_classification_history (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,company_id text NOT NULL,source_kind text NOT NULL,file_id uuid NOT NULL,
 snapshot jsonb NOT NULL,actor text NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION proar_ged_files(p_company text)
RETURNS TABLE(source_kind text,file_id uuid,label text,parent_id uuid,sha256 text,size_bytes integer,created_at timestamptz) LANGUAGE sql STABLE AS $$
 SELECT 'contract',f.id,f.label,f.contract_id,f.sha256,f.size_bytes,f.created_at FROM proar_contract_files f WHERE f.company_id=p_company
 UNION ALL
 SELECT 'dossier',f.id,'Anexo PNCP '||f.document_sequence::text,f.version_id,f.sha256,f.size_bytes,f.created_at FROM proar_rpa_dossier_files f WHERE f.company_id=p_company
$$;
CREATE OR REPLACE FUNCTION proar_ged_classify(p_company text,p_kind text,p_file uuid,p_category text,p_review date,p_hold boolean,p_note text,p_revision integer,p_actor text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE saved record;
BEGIN
 IF p_kind NOT IN ('contract','dossier') OR p_category NOT IN ('contract','amendment','proof','notice','attachment','other') OR p_hold IS NULL OR length(btrim(coalesce(p_note,''))) NOT BETWEEN 5 AND 1000 OR p_revision<0 THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT 1 FROM proar_ged_files(p_company) f WHERE f.source_kind=p_kind AND f.file_id=p_file) THEN RETURN false; END IF;
 IF p_revision=0 THEN
 INSERT INTO proar_ged_classification(company_id,source_kind,file_id,category,review_date,hold,note,actor) VALUES(p_company,p_kind,p_file,p_category,p_review,p_hold,btrim(p_note),p_actor)
 ON CONFLICT DO NOTHING RETURNING * INTO saved;
 ELSE
 UPDATE proar_ged_classification SET category=p_category,review_date=p_review,hold=p_hold,note=btrim(p_note),actor=p_actor,updated_at=now(),revision=revision+1
 WHERE company_id=p_company AND source_kind=p_kind AND file_id=p_file AND revision=p_revision RETURNING * INTO saved;
 END IF;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO proar_ged_classification_history(company_id,source_kind,file_id,snapshot,actor) VALUES(p_company,p_kind,p_file,to_jsonb(saved),p_actor);
 RETURN true;
END;
$$;
