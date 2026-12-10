-- V14: contratos privados vinculados aos clientes existentes e aditivos imutáveis.
CREATE TABLE IF NOT EXISTS proar_private_contracts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id text NOT NULL,request_id uuid NOT NULL,
 customer_id text NOT NULL,contract_number text NOT NULL,title text NOT NULL,
 start_date date NOT NULL,end_date date NOT NULL CHECK(end_date>=start_date),
 amount numeric(14,2) NOT NULL CHECK(amount>=0),responsible text NOT NULL,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','closed','cancelled')),
 revision integer NOT NULL DEFAULT 1,actor text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(company_id,request_id),UNIQUE(company_id,contract_number)
);
CREATE TABLE IF NOT EXISTS proar_private_contract_amendments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id text NOT NULL,contract_id uuid NOT NULL REFERENCES proar_private_contracts(id),request_id uuid NOT NULL,
 old_end date NOT NULL,new_end date NOT NULL,old_amount numeric(14,2) NOT NULL,new_amount numeric(14,2) NOT NULL CHECK(new_amount>=0),
 reason text NOT NULL,actor text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(company_id,request_id)
);
CREATE TABLE IF NOT EXISTS proar_private_contract_obligations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id text NOT NULL,contract_id uuid NOT NULL REFERENCES proar_private_contracts(id),request_id uuid NOT NULL,
 title text NOT NULL,due_date date NOT NULL,responsible text NOT NULL,status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','completed','cancelled')),
 actor text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(company_id,request_id)
);
CREATE TABLE IF NOT EXISTS proar_private_contract_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,company_id text NOT NULL,contract_id uuid NOT NULL,
 entity text NOT NULL,actor text NOT NULL,snapshot jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION proar_private_contract_audit_write() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO proar_private_contract_audit(company_id,contract_id,entity,actor,snapshot)
 VALUES(NEW.company_id,CASE WHEN TG_TABLE_NAME='proar_private_contracts' THEN (to_jsonb(NEW)->>'id')::uuid ELSE (to_jsonb(NEW)->>'contract_id')::uuid END,TG_TABLE_NAME,NEW.actor,to_jsonb(NEW));
 RETURN NEW;
END;
$$;
CREATE OR REPLACE TRIGGER proar_private_contract_audit_trigger AFTER INSERT OR UPDATE ON proar_private_contracts FOR EACH ROW EXECUTE FUNCTION proar_private_contract_audit_write();
CREATE OR REPLACE TRIGGER proar_private_amendment_audit_trigger AFTER INSERT ON proar_private_contract_amendments FOR EACH ROW EXECUTE FUNCTION proar_private_contract_audit_write();
CREATE OR REPLACE TRIGGER proar_private_obligation_audit_trigger AFTER INSERT OR UPDATE ON proar_private_contract_obligations FOR EACH ROW EXECUTE FUNCTION proar_private_contract_audit_write();
CREATE OR REPLACE FUNCTION proar_private_contract_create(p_company text,p_request uuid,p_customer text,p_number text,p_title text,p_start date,p_end date,p_amount numeric,p_responsible text,p_actor text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE cid uuid;
BEGIN
 SELECT id INTO cid FROM proar_private_contracts WHERE company_id=p_company AND request_id=p_request;
 IF cid IS NOT NULL THEN RETURN cid; END IF;
 IF NOT EXISTS(SELECT 1 FROM proar_state s CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.payload->'customers')='array' THEN s.payload->'customers' ELSE '[]'::jsonb END) c WHERE s.id=p_company AND coalesce(s.payload->>'_companyId',p_company)=p_company AND c->>'id'=p_customer AND lower(coalesce(c->>'status',''))<>'inativo') THEN RETURN NULL; END IF;
 IF NOT EXISTS(SELECT 1 FROM proar_automation_employee_directory(p_company) WHERE username=p_responsible) OR p_end<p_start OR p_amount<0 OR length(btrim(p_number)) NOT BETWEEN 1 AND 80 OR length(btrim(p_title)) NOT BETWEEN 3 AND 200 THEN RETURN NULL; END IF;
 INSERT INTO proar_private_contracts(company_id,request_id,customer_id,contract_number,title,start_date,end_date,amount,responsible,actor)
 VALUES(p_company,p_request,p_customer,btrim(p_number),btrim(p_title),p_start,p_end,p_amount,p_responsible,p_actor)
 ON CONFLICT DO NOTHING RETURNING id INTO cid;
 IF cid IS NULL THEN SELECT id INTO cid FROM proar_private_contracts WHERE company_id=p_company AND request_id=p_request; END IF;
 RETURN cid;
END;
$$;
CREATE OR REPLACE FUNCTION proar_private_contract_status(p_company text,p_id uuid,p_revision integer,p_status text,p_actor text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 UPDATE proar_private_contracts c SET status=p_status,revision=revision+1,actor=p_actor,updated_at=now()
 WHERE company_id=p_company AND id=p_id AND revision=p_revision AND
 ((status='draft' AND p_status='active') OR (status='active' AND p_status='closed') OR (status IN ('draft','active') AND p_status='cancelled'))
 AND (p_status<>'active' OR EXISTS(SELECT 1 FROM proar_automation_employee_directory(p_company) e WHERE e.username=c.responsible));
 RETURN FOUND;
END;
$$;
CREATE OR REPLACE FUNCTION proar_private_contract_amend(p_company text,p_id uuid,p_request uuid,p_revision integer,p_end date,p_amount numeric,p_reason text,p_actor text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE c record;
BEGIN
 SELECT * INTO c FROM proar_private_contracts WHERE company_id=p_company AND id=p_id FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM proar_private_contract_amendments WHERE company_id=p_company AND contract_id=p_id AND request_id=p_request) THEN RETURN true; END IF;
 IF c.status<>'active' OR c.revision<>p_revision OR p_end<c.start_date OR p_amount<0 OR length(btrim(p_reason)) NOT BETWEEN 5 AND 1000 OR (c.end_date=p_end AND c.amount=p_amount) THEN RETURN false; END IF;
 INSERT INTO proar_private_contract_amendments(company_id,contract_id,request_id,old_end,new_end,old_amount,new_amount,reason,actor)
 VALUES(p_company,p_id,p_request,c.end_date,p_end,c.amount,p_amount,btrim(p_reason),p_actor);
 UPDATE proar_private_contracts SET end_date=p_end,amount=p_amount,revision=revision+1,actor=p_actor,updated_at=now() WHERE id=p_id AND company_id=p_company;
 RETURN true;
END;
$$;
CREATE OR REPLACE FUNCTION proar_private_obligation_create(p_company text,p_contract uuid,p_request uuid,p_title text,p_due date,p_responsible text,p_actor text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE oid uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM proar_private_contracts WHERE id=p_contract AND company_id=p_company AND status IN ('draft','active')) OR NOT EXISTS(SELECT 1 FROM proar_automation_employee_directory(p_company) WHERE username=p_responsible) OR length(btrim(p_title)) NOT BETWEEN 3 AND 200 THEN RETURN NULL; END IF;
 INSERT INTO proar_private_contract_obligations(company_id,contract_id,request_id,title,due_date,responsible,actor)
 VALUES(p_company,p_contract,p_request,btrim(p_title),p_due,p_responsible,p_actor) ON CONFLICT DO NOTHING RETURNING id INTO oid;
 IF oid IS NULL THEN SELECT id INTO oid FROM proar_private_contract_obligations WHERE company_id=p_company AND contract_id=p_contract AND request_id=p_request; END IF;
 RETURN oid;
END;
$$;
CREATE OR REPLACE FUNCTION proar_private_obligation_decide(p_company text,p_id uuid,p_status text,p_actor text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 IF p_status NOT IN ('completed','cancelled') THEN RETURN false; END IF;
 UPDATE proar_private_contract_obligations SET status=p_status,actor=p_actor,updated_at=now() WHERE company_id=p_company AND id=p_id AND status='pending';
 RETURN FOUND;
END;
$$;
CREATE OR REPLACE FUNCTION proar_automation_deadlines(p_company text)
RETURNS TABLE(kind text,source_id text,title text,category text,due_date date,days_left integer,band text)
LANGUAGE sql STABLE AS $$
 WITH state AS (
  SELECT payload FROM proar_state WHERE id=p_company AND coalesce(payload->>'_companyId',p_company)=p_company
 ), records AS (
  SELECT 'contract'::text kind,r->>'id' source_id,coalesce(nullif(r->>'name',''),'Certame') title,coalesce(r->>'category','Contrato público') category,r->>'endDate' due
  FROM state CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(payload->'moduleRecords'->'Certames')='array' THEN payload->'moduleRecords'->'Certames' ELSE '[]'::jsonb END) r
  WHERE coalesce(r->>'status','') !~* 'encerr|cancel|suspens|inativ'
  UNION ALL
  SELECT 'qualification',r->>'id',coalesce(nullif(r->>'name',''),'Documento'),coalesce(r->>'category','Habilitação'),r->>'expiresAt'
  FROM state CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(payload->'moduleRecords'->'Documentação / Habilitação')='array' THEN payload->'moduleRecords'->'Documentação / Habilitação' ELSE '[]'::jsonb END) r
  WHERE coalesce(r->>'status','') !~* 'cancel|inativ|rejeit'
  UNION ALL
  SELECT 'employee',jsonb_build_array(e->>'id',d->>'id')::text,coalesce(nullif(d->>'name',''),nullif(d->>'type',''),'Documento de funcionário'), 'Documento de funcionário',d->>'expiresAt'
  FROM state CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(payload->'moduleRecords'->'Funcionários')='array' THEN payload->'moduleRecords'->'Funcionários' ELSE '[]'::jsonb END) e
  CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(e->'employeeDocuments')='array' THEN e->'employeeDocuments' ELSE '[]'::jsonb END) d
  WHERE lower(btrim(coalesce(e->>'status',''))) <> 'inativo' AND nullif(e->>'id','') IS NOT NULL AND nullif(d->>'id','') IS NOT NULL
  UNION ALL
  SELECT 'bidding',payload->>'id',coalesce(nullif(payload->>'name',''),'Documento de licitação'),coalesce(payload->>'category','Licitação'),payload->>'validUntil'
  FROM proar_state WHERE id LIKE 'bidding-doc-v1:%' AND payload->>'companyId'=p_company AND payload->>'uploaded'='true'
    AND coalesce(payload->>'noExpiry','false')<>'true' AND coalesce(payload->>'review','')<>'rejected'
  UNION ALL
  SELECT 'contract','private:'||c.id::text,c.title,'Contrato privado',c.end_date::text
  FROM proar_private_contracts c WHERE c.company_id=p_company AND c.status='active'
 ), dates AS (
  SELECT DISTINCT ON (kind,source_id) kind,source_id,left(title,200) title,left(category,120) category,proar_automation_date(due) due_date
  FROM records WHERE length(coalesce(source_id,'')) BETWEEN 1 AND 300
  ORDER BY kind,source_id,due DESC
 ), remaining AS (
  SELECT *,due_date-(now() AT TIME ZONE 'America/Sao_Paulo')::date AS days_left FROM dates WHERE due_date IS NOT NULL
 )
 SELECT kind,source_id,title,category,due_date,days_left,
 CASE WHEN days_left<0 THEN 'Vencido' WHEN days_left=0 THEN 'Vence hoje' WHEN days_left<=7 THEN 'Até 7 dias' WHEN days_left<=30 THEN 'Até 30 dias' ELSE 'Em dia' END
 FROM remaining
$$;

