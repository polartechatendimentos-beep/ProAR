CREATE TABLE IF NOT EXISTS proar_asset_checklist_review (
 company_id text NOT NULL,
 request_id uuid NOT NULL,
 asset_id text NOT NULL,
 order_id text NOT NULL,
 author text NOT NULL,
 context_hash text NOT NULL CHECK (context_hash ~ '^[0-9a-f]{64}$'),
 submission jsonb NOT NULL CHECK (jsonb_typeof(submission) = 'object'),
 submission_hash text NOT NULL CHECK (submission_hash ~ '^[0-9a-f]{64}$'),
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','returned')),
 created_at timestamptz NOT NULL DEFAULT now(),
 decided_at timestamptz,
 decided_by text,
 decision_reason text,
 PRIMARY KEY (company_id,request_id),
 CHECK ((status='pending' AND decided_at IS NULL AND decided_by IS NULL AND decision_reason IS NULL)
 OR (status IN ('accepted','returned') AND decided_at IS NOT NULL AND decided_by IS NOT NULL AND decided_by<>author AND decision_reason IS NOT NULL AND length(btrim(decision_reason)) BETWEEN 1 AND 2000))
);
CREATE INDEX IF NOT EXISTS proar_asset_checklist_review_order_idx ON proar_asset_checklist_review(company_id,order_id,asset_id,created_at DESC);
CREATE INDEX IF NOT EXISTS proar_asset_checklist_review_pending_idx ON proar_asset_checklist_review(company_id,status,created_at DESC);
REVOKE ALL ON proar_asset_checklist_review FROM PUBLIC;
