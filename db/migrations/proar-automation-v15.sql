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

-- Templates RPA: ordered requests, each independently approved and executed.
CREATE TABLE IF NOT EXISTS proar_rpa_templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id text NOT NULL,name text NOT NULL,
 steps jsonb NOT NULL,actor text NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS proar_rpa_batches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id text NOT NULL,template_id uuid NOT NULL REFERENCES proar_rpa_templates(id),
 request_id uuid NOT NULL,actor text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(company_id,request_id)
);
ALTER TABLE proar_rpa_jobs ADD COLUMN IF NOT EXISTS batch_id uuid REFERENCES proar_rpa_batches(id);
ALTER TABLE proar_rpa_jobs ADD COLUMN IF NOT EXISTS batch_step integer;
CREATE UNIQUE INDEX IF NOT EXISTS proar_rpa_batch_step_unique ON proar_rpa_jobs(batch_id,batch_step) WHERE batch_id IS NOT NULL;
CREATE OR REPLACE FUNCTION proar_rpa_template_create(p_company text,p_name text,p_steps jsonb,p_actor text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE tid uuid;
BEGIN
 IF length(btrim(coalesce(p_name,''))) NOT BETWEEN 3 AND 100 OR jsonb_typeof(p_steps) IS DISTINCT FROM 'array' THEN RETURN NULL; END IF;
 IF jsonb_array_length(p_steps) NOT BETWEEN 1 AND 8 OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(p_steps) s WHERE s NOT IN ('pncp_public_probe','bll_public_probe') OR s IS NULL) THEN RETURN NULL; END IF;
 INSERT INTO proar_rpa_templates(company_id,name,steps,actor) VALUES(p_company,btrim(p_name),p_steps,p_actor) RETURNING id INTO tid;
 RETURN tid;
END;
$$;
CREATE OR REPLACE FUNCTION proar_rpa_template_enqueue(p_company text,p_template uuid,p_request uuid,p_actor text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE bid uuid; plan jsonb;
BEGIN
 SELECT id INTO bid FROM proar_rpa_batches WHERE company_id=p_company AND request_id=p_request;
 IF bid IS NOT NULL THEN RETURN bid; END IF;
 SELECT steps INTO plan FROM proar_rpa_templates WHERE company_id=p_company AND id=p_template;
 IF NOT FOUND THEN RETURN NULL; END IF;
 INSERT INTO proar_rpa_batches(company_id,template_id,request_id,actor) VALUES(p_company,p_template,p_request,p_actor)
 ON CONFLICT(company_id,request_id) DO NOTHING RETURNING id INTO bid;
 IF bid IS NULL THEN SELECT id INTO bid FROM proar_rpa_batches WHERE company_id=p_company AND request_id=p_request; RETURN bid; END IF;
 INSERT INTO proar_rpa_jobs(company_id,request_id,kind,actor,batch_id,batch_step)
 SELECT p_company,gen_random_uuid(),s.kind,p_actor,bid,s.n::int FROM jsonb_array_elements_text(plan) WITH ORDINALITY s(kind,n);
 RETURN bid;
END;
$$;
CREATE OR REPLACE FUNCTION proar_automation_sources(p_company text,p_trigger text)
RETURNS TABLE(source_id text, source_status text, source_category text)
LANGUAGE sql STABLE AS $$
  SELECT DISTINCT ON (q.source_id) q.source_id,q.source_status,q.source_category FROM (
  SELECT item->>'id' AS source_id,coalesce(item->>'status','') AS source_status,coalesce(item->>'category','') AS source_category
  FROM proar_state s
  CROSS JOIN LATERAL (
    SELECT CASE replace(p_trigger,'.status_alterado',CASE WHEN p_trigger LIKE 'os.%' THEN '.criada' WHEN p_trigger LIKE 'venda.%' OR p_trigger LIKE 'compra.%' THEN '.criada' WHEN p_trigger LIKE 'licitacao.%' THEN '.importada' ELSE '.criado' END)
      WHEN 'cliente.criado' THEN s.payload->'customers'
      WHEN 'estoque.criado' THEN s.payload->'moduleRecords'->'Estoque'
      WHEN 'produto.criado' THEN s.payload->'moduleRecords'->'Produtos'
      WHEN 'fornecedor.criado' THEN s.payload->'moduleRecords'->'Fornecedores'
      WHEN 'equipamento.criado' THEN s.payload->'moduleRecords'->'Equipamentos'
      WHEN 'os.criada' THEN s.payload->'serviceOrders'
      WHEN 'orcamento.criado' THEN s.payload->'moduleRecords'->'Orçamentos'
      WHEN 'venda.criada' THEN s.payload->'moduleRecords'->'Vendas'
      WHEN 'compra.criada' THEN s.payload->'moduleRecords'->'Compras'
      WHEN 'financeiro.criado' THEN s.payload->'moduleRecords'->'Financeiro'
      WHEN 'pmoc.criado' THEN s.payload->'moduleRecords'->'PMOC'
      WHEN 'licitacao.importada' THEN s.payload->'moduleRecords'->'Oportunidades importadas'
      ELSE '[]'::jsonb END AS records
  ) a
  CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(a.records)='array' THEN a.records ELSE '[]'::jsonb END) item
  WHERE s.id=p_company AND coalesce(s.payload->>'_companyId',p_company)=p_company
    AND length(coalesce(item->>'id','')) BETWEEN 1 AND 200
  UNION ALL
  SELECT item->>'id','',coalesce(item->>'category','')
  FROM proar_state w CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(w.payload->'projects')='array' THEN w.payload->'projects' ELSE '[]'::jsonb END) item
  WHERE p_trigger='obra.criada' AND w.id='workprojects-'||p_company AND w.payload->>'companyId'=p_company AND length(coalesce(item->>'id','')) BETWEEN 1 AND 200
  UNION ALL
  SELECT jsonb_build_array(w.payload->>'workId',item->>'id')::text,coalesce(item->>'status',''),coalesce(item->>'kind','')
  FROM proar_state w CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(w.payload->'houses')='array' THEN w.payload->'houses' ELSE '[]'::jsonb END) item
  WHERE p_trigger IN ('unidade_obra.criada','unidade_obra.status_alterado') AND w.id='workmap-'||p_company AND w.payload->>'companyId'=p_company
    AND nullif(w.payload->>'workId','') IS NOT NULL AND length(coalesce(item->>'id','')) BETWEEN 1 AND 100
  UNION ALL
  SELECT jsonb_build_array(d.kind,d.source_id,d.due_date,d.band)::text,d.band,d.category
  FROM proar_automation_deadlines(p_company) d
  WHERE d.days_left<=30 AND ((p_trigger='documento.vencimento' AND d.kind<>'contract') OR (p_trigger='contrato.vencimento' AND d.kind='contract'))
  UNION ALL
  SELECT jsonb_build_array(d.source_id,d.due_date,d.band)::text,d.band,d.direction
  FROM proar_automation_finance_due(p_company) d
  WHERE d.days_left<=30 AND ((p_trigger='financeiro.receber_vencimento' AND d.direction='Receber') OR (p_trigger='financeiro.pagar_vencimento' AND d.direction='Pagar'))
  UNION ALL
  SELECT m.source_id,'Pendente de conciliação',m.kind FROM proar_automation_reconciliation(p_company) m WHERE p_trigger='financeiro.conciliacao_pendente'
  UNION ALL
  SELECT encode(sha256(convert_to(s.id,'UTF8')),'hex'),coalesce(s.payload->>'stage',''),coalesce(s.payload->>'sector','')
  FROM proar_state s WHERE p_trigger IN ('crm.contato_criado','crm.status_alterado') AND s.id LIKE 'chatdesk:%' AND s.payload->>'companyId'=p_company
  UNION ALL
  SELECT encode(sha256(convert_to(s.id||':'||(s.payload->'followUpTask'->>'id'),'UTF8')),'hex'),'Pendente',coalesce(s.payload->>'sector','')
  FROM proar_state s WHERE p_trigger='crm.retorno_pendente' AND s.id LIKE 'chatdesk:%' AND s.payload->>'companyId'=p_company AND s.payload->'followUpTask'->>'status'='Pendente' AND nullif(s.payload->'followUpTask'->>'id','') IS NOT NULL
  UNION ALL
  SELECT e.event_id,e.status,e.category FROM proar_automation_integration_events e
  WHERE p_trigger='integracao.evento' AND e.company_id=p_company
  UNION ALL
  SELECT o.id::text,o.status,'Obrigação contratual' FROM proar_private_contract_obligations o JOIN proar_private_contracts c ON c.id=o.contract_id AND c.company_id=o.company_id
  WHERE p_trigger='contrato.obrigacao_criada' AND o.company_id=p_company AND c.status IN ('draft','active')
  UNION ALL
  SELECT jsonb_build_array(o.id,o.due_date,CASE WHEN o.due_date<d.today THEN 'Vencido' WHEN o.due_date=d.today THEN 'Vence hoje' WHEN o.due_date<=d.today+7 THEN 'Até 7 dias' ELSE 'Até 30 dias' END)::text,
  CASE WHEN o.due_date<d.today THEN 'Vencido' WHEN o.due_date=d.today THEN 'Vence hoje' WHEN o.due_date<=d.today+7 THEN 'Até 7 dias' ELSE 'Até 30 dias' END,'Obrigação contratual'
  FROM proar_private_contract_obligations o JOIN proar_private_contracts c ON c.id=o.contract_id AND c.company_id=o.company_id
  CROSS JOIN LATERAL (SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date today) d
  WHERE p_trigger='contrato.obrigacao_vencimento' AND o.company_id=p_company AND c.status='active' AND o.status='pending' AND o.due_date<=d.today+30
  UNION ALL
  SELECT a.id::text,'Registrado','Aditivo contratual' FROM proar_private_contract_amendments a
  WHERE p_trigger='contrato.aditivo_registrado' AND a.company_id=p_company
  UNION ALL
  SELECT source_id,status,category FROM proar_fiscal_pending(p_company) WHERE p_trigger='fiscal.pendente'
  ) q ORDER BY q.source_id,q.source_status,q.source_category
$$;



