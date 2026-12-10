-- V15: fiscal consultivo, pré-conciliação de extrato e fila de notificações de saída.
CREATE OR REPLACE FUNCTION proar_fiscal_pending(p_company text)
RETURNS TABLE(source_id text,title text,category text,status text) LANGUAGE sql STABLE AS $$
 SELECT r->>'id',left(coalesce(r->>'name','Documento fiscal'),200),coalesce(r->>'category','Fiscal'),coalesce(r->>'status','')
 FROM proar_state s CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.payload->'moduleRecords'->'Central Fiscal')='array' THEN s.payload->'moduleRecords'->'Central Fiscal' ELSE '[]'::jsonb END) r
 WHERE s.id=p_company AND coalesce(s.payload->>'_companyId',p_company)=p_company AND nullif(r->>'id','') IS NOT NULL
 AND coalesce(r->>'status','') !~* 'autorizad|emitid|cancelad|conclu[ií]d'
$$;
CREATE OR REPLACE FUNCTION proar_bank_candidates(p_company text,p_account text,p_date date,p_amount numeric)
RETURNS TABLE(movement_id text,title text,movement_date date,amount numeric) LANGUAGE sql STABLE AS $$
 SELECT m->>'id',left(coalesce(m->>'name','Movimento'),200),proar_automation_date(left(m->>'createdAt',10)),(m->>'signedValue')::numeric
 FROM proar_state s CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.payload->'moduleRecords'->'Razão financeiro')='array' THEN s.payload->'moduleRecords'->'Razão financeiro' ELSE '[]'::jsonb END) m
 WHERE s.id=p_company AND coalesce(s.payload->>'_companyId',p_company)=p_company AND m->>'accountId'=p_account
 AND m->>'kind' IN ('Baixa','Estorno') AND jsonb_typeof(m->'signedValue')='number'
 AND CASE WHEN jsonb_typeof(m->'signedValue')='number' THEN round((m->>'signedValue')::numeric,2)=p_amount ELSE false END
 AND abs(proar_automation_date(left(m->>'createdAt',10))-p_date)<=2
 AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(s.payload->'moduleRecords'->'Conciliações')='array' THEN s.payload->'moduleRecords'->'Conciliações' ELSE '[]'::jsonb END) c WHERE c->>'movementId'=m->>'id')
 ORDER BY 3,1
$$;
CREATE TABLE IF NOT EXISTS proar_automation_outbox (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id text NOT NULL,request_id uuid NOT NULL,
 payload jsonb NOT NULL,status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sending','sent','failed','uncertain')),
 actor text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),http_status integer,
 UNIQUE(company_id,request_id)
);
CREATE OR REPLACE FUNCTION proar_outbox_create(p_company text,p_request uuid,p_actor text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE oid uuid;
BEGIN
 INSERT INTO proar_automation_outbox(company_id,request_id,payload,actor) VALUES(p_company,p_request,jsonb_build_object('event','proar.operational_summary','metrics',proar_automation_metrics(p_company)),p_actor)
 ON CONFLICT(company_id,request_id) DO NOTHING RETURNING id INTO oid;
 IF oid IS NULL THEN SELECT id INTO oid FROM proar_automation_outbox WHERE company_id=p_company AND request_id=p_request; END IF;
 RETURN oid;
END;
$$;
CREATE OR REPLACE FUNCTION proar_outbox_claim(p_company text,p_id uuid) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE v jsonb;
BEGIN
 UPDATE proar_automation_outbox SET status='sending',updated_at=now() WHERE company_id=p_company AND id=p_id AND status='pending' RETURNING payload INTO v;
 RETURN v;
END;
$$;
CREATE OR REPLACE FUNCTION proar_outbox_finish(p_company text,p_id uuid,p_status text,p_http integer) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 IF p_status NOT IN ('sent','failed','uncertain') THEN RETURN false; END IF;
 UPDATE proar_automation_outbox SET status=p_status,http_status=p_http,updated_at=now() WHERE company_id=p_company AND id=p_id AND status='sending';
 RETURN FOUND;
END;
$$;
CREATE TABLE IF NOT EXISTS proar_contract_files (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id text NOT NULL,contract_id uuid NOT NULL REFERENCES proar_private_contracts(id),
 label text NOT NULL,sha256 text NOT NULL CHECK(sha256 ~ '^[a-f0-9]{64}$'),size_bytes integer NOT NULL CHECK(size_bytes BETWEEN 5 AND 2097152),
 pathname text NOT NULL,actor text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(contract_id,sha256)
);
CREATE OR REPLACE FUNCTION proar_contract_file_register(p_company text,p_contract uuid,p_label text,p_sha text,p_size integer,p_path text,p_actor text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE fid uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM proar_private_contracts WHERE company_id=p_company AND id=p_contract) OR p_sha !~ '^[a-f0-9]{64}$' OR p_size NOT BETWEEN 5 AND 2097152 OR length(btrim(p_label)) NOT BETWEEN 1 AND 200 OR p_path IS DISTINCT FROM 'proar-private/contracts/'||encode(sha256(convert_to(p_company,'UTF8')),'hex')||'/'||p_contract||'/'||p_sha||'.pdf' THEN RETURN NULL; END IF;
 INSERT INTO proar_contract_files(company_id,contract_id,label,sha256,size_bytes,pathname,actor) VALUES(p_company,p_contract,btrim(p_label),p_sha,p_size,p_path,p_actor) ON CONFLICT(contract_id,sha256) DO NOTHING RETURNING id INTO fid;
 IF fid IS NULL THEN SELECT id INTO fid FROM proar_contract_files WHERE company_id=p_company AND contract_id=p_contract AND sha256=p_sha; END IF;
 RETURN fid;
END;
$$;
