-- V21: evidence from an authorized adapter, separate from human review.
CREATE TABLE IF NOT EXISTS proar_certificate_provider_checks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id text NOT NULL,document_id text NOT NULL,
 sha256 text NOT NULL,category text NOT NULL,outcome text NOT NULL CHECK(outcome IN ('confirmed','divergent','unavailable')),
 protocol text NOT NULL,checked_at timestamptz NOT NULL,actor text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(company_id,document_id,sha256,protocol)
);
CREATE OR REPLACE FUNCTION proar_certificate_provider_record(p_company text,p_document text,p_sha text,p_category text,p_outcome text,p_protocol text,p_checked timestamptz,p_actor text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE sid uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM proar_certificate_candidates(p_company) c WHERE c.document_id=p_document AND c.sha256=p_sha AND c.category=p_category) OR p_outcome NOT IN ('confirmed','divergent','unavailable') OR p_protocol !~ '^[a-zA-Z0-9_.:/-]{3,120}$' OR abs(extract(epoch FROM now()-p_checked))>300 THEN RETURN NULL; END IF;
 INSERT INTO proar_certificate_provider_checks(company_id,document_id,sha256,category,outcome,protocol,checked_at,actor) VALUES(p_company,p_document,p_sha,p_category,p_outcome,p_protocol,p_checked,p_actor) ON CONFLICT DO NOTHING RETURNING id INTO sid;
 IF sid IS NULL THEN SELECT id INTO sid FROM proar_certificate_provider_checks WHERE company_id=p_company AND document_id=p_document AND sha256=p_sha AND protocol=p_protocol AND outcome=p_outcome; END IF;
 RETURN sid;
END;
$$;
