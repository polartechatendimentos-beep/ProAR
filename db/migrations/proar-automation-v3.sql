-- V3: eventos observados de transição e obras. Aplicar após v2.
CREATE TABLE IF NOT EXISTS proar_automation_status_seen (
 flow_id uuid NOT NULL REFERENCES proar_automation_flows(id),
 source_id text NOT NULL,
 last_status text NOT NULL,
 revision bigint NOT NULL DEFAULT 0,
 PRIMARY KEY(flow_id,source_id)
);
CREATE TABLE IF NOT EXISTS proar_automation_transitions (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 company_id text NOT NULL,
 flow_id uuid NOT NULL REFERENCES proar_automation_flows(id),
 source_id text NOT NULL,
 revision bigint NOT NULL,
 previous_status text NOT NULL,
 next_status text NOT NULL,
 observed_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(flow_id,source_id,revision)
);
CREATE INDEX IF NOT EXISTS proar_automation_transitions_company_idx ON proar_automation_transitions(company_id,id DESC);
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
  ) q ORDER BY q.source_id,q.source_status,q.source_category
$$;



CREATE OR REPLACE FUNCTION proar_automation_baseline_status() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT NEW.enabled OR NEW.definition->>'trigger' NOT LIKE '%.status_alterado' THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND OLD.enabled THEN RETURN NEW; END IF;
 INSERT INTO proar_automation_status_seen(flow_id,source_id,last_status)
 SELECT NEW.id,source_id,source_status FROM proar_automation_sources(NEW.company_id,NEW.definition->>'trigger')
 ON CONFLICT(flow_id,source_id) DO UPDATE SET last_status=EXCLUDED.last_status;
 RETURN NEW;
END;
$$;
CREATE OR REPLACE TRIGGER proar_automation_status_baseline AFTER INSERT OR UPDATE ON proar_automation_flows FOR EACH ROW EXECUTE FUNCTION proar_automation_baseline_status();
CREATE OR REPLACE FUNCTION proar_automation_scan_transitions(p_company text,p_flow uuid) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE f record; src record; old_state record; event text; n integer:=0; affected integer; rev bigint;
BEGIN
 SELECT * INTO f FROM proar_automation_flows WHERE id=p_flow AND company_id=p_company AND enabled FOR UPDATE;
 IF NOT FOUND OR f.definition->>'trigger' NOT LIKE '%.status_alterado' THEN RETURN 0; END IF;
 FOR src IN SELECT * FROM proar_automation_sources(p_company,f.definition->>'trigger') LOOP
  SELECT * INTO old_state FROM proar_automation_status_seen WHERE flow_id=f.id AND source_id=src.source_id;
  IF NOT FOUND THEN
   INSERT INTO proar_automation_status_seen(flow_id,source_id,last_status) VALUES(f.id,src.source_id,src.source_status) ON CONFLICT DO NOTHING;
   CONTINUE;
  END IF;
  IF lower(btrim(old_state.last_status))=lower(btrim(src.source_status)) THEN CONTINUE; END IF;
  UPDATE proar_automation_status_seen SET last_status=src.source_status,revision=revision+1 WHERE flow_id=f.id AND source_id=src.source_id RETURNING revision INTO rev;
  INSERT INTO proar_automation_transitions(company_id,flow_id,source_id,revision,previous_status,next_status)
  VALUES(p_company,f.id,src.source_id,rev,old_state.last_status,src.source_status);
  IF nullif(btrim(f.definition->>'fromStatus'),'') IS NOT NULL AND lower(btrim(f.definition->>'fromStatus'))<>lower(btrim(old_state.last_status)) THEN CONTINUE; END IF;
  event:='transition:'||src.source_id||':'||rev;
  IF f.definition ? 'advanced' THEN
   n:=n+proar_automation_start(p_company,f.id,event,src.source_id,src.source_status,src.source_category,'system-cron',false);
  ELSE
   IF f.definition->'condition'->>'field'='always'
    OR (f.definition->'condition'->>'field'='status' AND lower(btrim(src.source_status))=lower(btrim(f.definition->'condition'->>'equals')))
    OR (f.definition->'condition'->>'field'='category' AND lower(btrim(src.source_category))=lower(btrim(f.definition->'condition'->>'equals'))) THEN
    INSERT INTO proar_automation_runs(company_id,flow_id,event_key,mode,status,title,detail,source_id,actor)
    VALUES(p_company,f.id,event,'live',CASE WHEN f.definition->'action'->>'kind'='approval' THEN 'awaiting_approval' ELSE 'pending_task' END,
    f.definition->'action'->>'title',f.definition->'action'->>'detail',src.source_id,'system-cron') ON CONFLICT(flow_id,event_key) DO NOTHING;
    GET DIAGNOSTICS affected=ROW_COUNT; n:=n+affected;
   END IF;
  END IF;
 END LOOP;
 RETURN n;
END;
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
    IF f.definition->>'trigger' LIKE '%.status_alterado' THEN
      total:=total+proar_automation_scan_transitions(p_company,f.id);
      CONTINUE;
    END IF;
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
