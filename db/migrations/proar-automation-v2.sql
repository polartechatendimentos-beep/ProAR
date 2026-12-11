-- Evolução aditiva do módulo publicado no PR 448. Executar após a migração inicial.
CREATE TABLE IF NOT EXISTS proar_automation_processes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 company_id text NOT NULL,
 flow_id uuid NOT NULL REFERENCES proar_automation_flows(id),
 event_key text NOT NULL,
 source_id text,
 branch text NOT NULL CHECK(branch IN ('true','false')),
 steps jsonb NOT NULL,
 step_index integer NOT NULL DEFAULT 0,
 next_at timestamptz,
 active_run uuid REFERENCES proar_automation_runs(id),
 finished_at timestamptz,
 outcome text CHECK(outcome IN ('completed','rejected')),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(flow_id,event_key)
);
ALTER TABLE proar_automation_runs ADD COLUMN IF NOT EXISTS process_id uuid REFERENCES proar_automation_processes(id);
ALTER TABLE proar_automation_runs ADD COLUMN IF NOT EXISTS step_no integer;
ALTER TABLE proar_automation_runs ADD COLUMN IF NOT EXISTS responsible text;
ALTER TABLE proar_automation_runs ADD COLUMN IF NOT EXISTS due_at timestamptz;
CREATE INDEX IF NOT EXISTS proar_automation_process_due_idx ON proar_automation_processes(company_id,next_at) WHERE finished_at IS NULL AND active_run IS NULL;
CREATE TABLE IF NOT EXISTS proar_automation_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 company_id text NOT NULL,
 entity text NOT NULL,
 entity_id uuid NOT NULL,
 actor text NOT NULL,
 before_value jsonb,
 after_value jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS proar_automation_audit_company_idx ON proar_automation_audit(company_id,created_at DESC);
CREATE OR REPLACE FUNCTION proar_automation_audit_write() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO proar_automation_audit(company_id,entity,entity_id,actor,before_value,after_value)
 VALUES(NEW.company_id,TG_TABLE_NAME,NEW.id,NEW.actor,CASE WHEN TG_OP='UPDATE' THEN to_jsonb(OLD) ELSE NULL END,to_jsonb(NEW));
 RETURN NEW;
END;
$$;
CREATE OR REPLACE TRIGGER proar_automation_flow_audit AFTER INSERT OR UPDATE ON proar_automation_flows FOR EACH ROW EXECUTE FUNCTION proar_automation_audit_write();
CREATE OR REPLACE TRIGGER proar_automation_run_audit AFTER INSERT OR UPDATE ON proar_automation_runs FOR EACH ROW EXECUTE FUNCTION proar_automation_audit_write();

CREATE OR REPLACE FUNCTION proar_automation_select_steps(p_advanced jsonb,p_status text,p_category text)
RETURNS TABLE(matched boolean,steps jsonb) LANGUAGE sql IMMUTABLE AS $$
 WITH evaluations AS (
 SELECT CASE WHEN nullif(btrim(CASE r->>'field' WHEN 'status' THEN p_status WHEN 'category' THEN p_category ELSE '' END),'') IS NULL THEN false
 WHEN r->>'operator'='ne' THEN lower(btrim(CASE r->>'field' WHEN 'status' THEN p_status ELSE p_category END))<>lower(btrim(r->>'equals'))
 ELSE lower(btrim(CASE r->>'field' WHEN 'status' THEN p_status ELSE p_category END))=lower(btrim(r->>'equals')) END ok
 FROM jsonb_array_elements(p_advanced->'rules') r
 ), decision AS (
 SELECT CASE WHEN count(*)=0 THEN true WHEN p_advanced->>'join'='any' THEN bool_or(ok) ELSE bool_and(ok) END yes FROM evaluations
 )
 SELECT yes,CASE WHEN yes THEN p_advanced->'onTrue' ELSE p_advanced->'onFalse' END FROM decision
$$;
CREATE OR REPLACE FUNCTION proar_automation_start(p_company text,p_flow uuid,p_event text,p_source text,p_status text,p_category text,p_actor text,p_test boolean)
RETURNS integer LANGUAGE plpgsql AS $$
DECLARE f record; chosen record; item jsonb; affected integer; n integer:=0; idx integer:=0;
BEGIN
 SELECT * INTO f FROM proar_automation_flows WHERE id=p_flow AND company_id=p_company FOR UPDATE;
 IF NOT FOUND OR (NOT p_test AND NOT f.enabled) OR NOT (f.definition ? 'advanced') THEN RETURN 0; END IF;
 SELECT * INTO chosen FROM proar_automation_select_steps(f.definition->'advanced',p_status,p_category);
 IF jsonb_array_length(chosen.steps)=0 THEN
  INSERT INTO proar_automation_runs(company_id,flow_id,event_key,mode,status,title,detail,source_id,actor)
  VALUES(p_company,p_flow,p_event,CASE WHEN p_test THEN 'test' ELSE 'live' END,'ignored',f.definition->>'name','Nenhuma ação neste caminho.',p_source,p_actor)
  ON CONFLICT(flow_id,event_key) DO NOTHING;
  GET DIAGNOSTICS n=ROW_COUNT; RETURN n;
 END IF;
 IF p_test THEN
  FOR item IN SELECT value FROM jsonb_array_elements(chosen.steps) LOOP
   idx:=idx+1;
   INSERT INTO proar_automation_runs(company_id,flow_id,event_key,mode,status,title,detail,source_id,actor,step_no,responsible)
   VALUES(p_company,p_flow,p_event||':step:'||idx,'test','simulated',item->>'title',item->>'detail',p_source,p_actor,idx,item->>'responsible')
   ON CONFLICT(flow_id,event_key) DO NOTHING;
   GET DIAGNOSTICS affected=ROW_COUNT; n:=n+affected;
  END LOOP;
 ELSE
  INSERT INTO proar_automation_processes(company_id,flow_id,event_key,source_id,branch,steps,next_at)
  VALUES(p_company,p_flow,p_event,p_source,CASE WHEN chosen.matched THEN 'true' ELSE 'false' END,chosen.steps,now()+make_interval(mins=>(chosen.steps->0->>'delayMinutes')::integer))
  ON CONFLICT(flow_id,event_key) DO NOTHING;
  GET DIAGNOSTICS n=ROW_COUNT;
 END IF;
 RETURN n;
END;
$$;
CREATE OR REPLACE FUNCTION proar_automation_advance(p_company text) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE p record; item jsonb; rid uuid; n integer:=0;
BEGIN
 FOR p IN SELECT * FROM proar_automation_processes WHERE company_id=p_company AND finished_at IS NULL AND active_run IS NULL AND next_at<=now()
 ORDER BY next_at,id LIMIT 100 FOR UPDATE SKIP LOCKED LOOP
  item:=p.steps->p.step_index;
  INSERT INTO proar_automation_runs(company_id,flow_id,event_key,mode,status,title,detail,source_id,actor,process_id,step_no,responsible,due_at)
  VALUES(p_company,p.flow_id,p.event_key||':step:'||(p.step_index+1),'live',CASE WHEN item->>'kind'='approval' THEN 'awaiting_approval' ELSE 'pending_task' END,
  item->>'title',item->>'detail',p.source_id,'system-cron',p.id,p.step_index+1,item->>'responsible',
  CASE WHEN (item->>'slaMinutes')::integer>0 THEN now()+make_interval(mins=>(item->>'slaMinutes')::integer) ELSE NULL END)
  ON CONFLICT(flow_id,event_key) DO NOTHING RETURNING id INTO rid;
  IF rid IS NULL THEN SELECT id INTO rid FROM proar_automation_runs WHERE flow_id=p.flow_id AND event_key=p.event_key||':step:'||(p.step_index+1) AND company_id=p_company; END IF;
  IF rid IS NOT NULL THEN UPDATE proar_automation_processes SET active_run=rid,next_at=NULL WHERE id=p.id; n:=n+1; END IF;
 END LOOP;
 RETURN n;
END;
$$;
CREATE OR REPLACE FUNCTION proar_automation_resolve(p_company text,p_run uuid,p_decision text,p_actor text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE r record; p record; target text; expected text; next_idx integer;
BEGIN
 IF p_decision NOT IN ('approve','reject','complete') THEN RETURN false; END IF;
 SELECT * INTO r FROM proar_automation_runs WHERE id=p_run AND company_id=p_company AND mode='live';
 IF NOT FOUND THEN RETURN false; END IF;
 IF r.process_id IS NOT NULL THEN
  SELECT * INTO p FROM proar_automation_processes WHERE id=r.process_id AND company_id=p_company AND finished_at IS NULL FOR UPDATE;
  IF NOT FOUND OR p.active_run IS DISTINCT FROM p_run THEN RETURN false; END IF;
 END IF;
 expected:=CASE WHEN p_decision='complete' THEN 'pending_task' ELSE 'awaiting_approval' END;
 target:=CASE WHEN p_decision='reject' THEN 'rejected' WHEN p_decision='approve' AND r.process_id IS NULL THEN 'pending_task' ELSE 'completed' END;
 UPDATE proar_automation_runs SET status=target,actor=p_actor,updated_at=now() WHERE id=p_run AND company_id=p_company AND status=expected;
 IF NOT FOUND THEN RETURN false; END IF;
 IF r.process_id IS NOT NULL THEN
  next_idx:=p.step_index+1;
  IF p_decision='reject' OR next_idx>=jsonb_array_length(p.steps) THEN
   UPDATE proar_automation_processes SET finished_at=now(),outcome=CASE WHEN p_decision='reject' THEN 'rejected' ELSE 'completed' END,active_run=NULL,next_at=NULL WHERE id=p.id;
  ELSE
   UPDATE proar_automation_processes SET step_index=next_idx,active_run=NULL,next_at=now()+make_interval(mins=>(p.steps->next_idx->>'delayMinutes')::integer) WHERE id=p.id;
  END IF;
 END IF;
 RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION proar_automation_sources(p_company text,p_trigger text)
RETURNS TABLE(source_id text, source_status text, source_category text)
LANGUAGE sql STABLE AS $$
  SELECT DISTINCT ON (item->>'id') item->>'id',coalesce(item->>'status',''),coalesce(item->>'category','')
  FROM proar_state s
  CROSS JOIN LATERAL (
    SELECT CASE p_trigger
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
  ORDER BY item->>'id'
$$;


CREATE OR REPLACE FUNCTION proar_automation_scan(p_company text)
RETURNS integer LANGUAGE plpgsql AS $$
DECLARE
  f record;
  fresh_record record;
  affected integer;
  total integer := 0;
BEGIN
  FOR f IN SELECT * FROM proar_automation_flows
    WHERE company_id=p_company AND enabled AND definition->>'trigger'<>'manual'
    ORDER BY id FOR UPDATE SKIP LOCKED
  LOOP
    IF f.definition ? 'advanced' THEN
      FOR fresh_record IN WITH sources AS (
        SELECT * FROM proar_automation_sources(p_company,f.definition->>'trigger')
      ), fresh AS (
        INSERT INTO proar_automation_seen(flow_id,source_id)
        SELECT f.id,source_id FROM sources ON CONFLICT DO NOTHING RETURNING source_id
      ) SELECT sources.* FROM sources JOIN fresh USING(source_id)
      LOOP
        total:=total+proar_automation_start(p_company,f.id,'source:'||(f.definition->>'trigger')||':'||fresh_record.source_id,fresh_record.source_id,fresh_record.source_status,fresh_record.source_category,'system-cron',false);
      END LOOP;
      CONTINUE;
    END IF;
    WITH sources AS (
      SELECT * FROM proar_automation_sources(p_company,f.definition->>'trigger')
    ), fresh AS (
      INSERT INTO proar_automation_seen(flow_id,source_id)
      SELECT f.id,source_id FROM sources ON CONFLICT DO NOTHING RETURNING source_id
    )
    INSERT INTO proar_automation_runs(company_id,flow_id,event_key,mode,status,title,detail,source_id,actor)
    SELECT p_company,f.id,'source:'||(f.definition->>'trigger')||':'||s.source_id,'live',
      CASE WHEN f.definition->'action'->>'kind'='approval' THEN 'awaiting_approval' ELSE 'pending_task' END,
      f.definition->'action'->>'title',f.definition->'action'->>'detail',s.source_id,'system-cron'
    FROM sources s JOIN fresh n USING(source_id)
    WHERE f.definition->'condition'->>'field'='always'
      OR (f.definition->'condition'->>'field'='status' AND lower(btrim(s.source_status))=lower(btrim(f.definition->'condition'->>'equals')))
      OR (f.definition->'condition'->>'field'='category' AND lower(btrim(s.source_category))=lower(btrim(f.definition->'condition'->>'equals')))
    ON CONFLICT(flow_id,event_key) DO NOTHING;
    GET DIAGNOSTICS affected=ROW_COUNT;
    total:=total+affected;
  END LOOP;
  RETURN total+proar_automation_advance(p_company);
END;
$$;
