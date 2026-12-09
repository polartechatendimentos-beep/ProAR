-- v2: apply only after backup and isolated Neon validation. Existing tables and cron remain.
BEGIN;
CREATE TABLE IF NOT EXISTS proar_automation_status_seen (
 flow_id uuid NOT NULL REFERENCES proar_automation_flows(id),
 source_id text NOT NULL,
 last_status text NOT NULL,
 PRIMARY KEY(flow_id,source_id)
);
CREATE OR REPLACE FUNCTION proar_automation_sources(p_company text,p_trigger text)
RETURNS TABLE(source_id text, source_status text, source_category text)
LANGUAGE sql STABLE AS $$
 SELECT * FROM (
  SELECT DISTINCT ON (item->>'id') item->>'id' AS source_id,coalesce(item->>'status','') AS source_status,coalesce(item->>'category','') AS source_category
  FROM proar_state s
  CROSS JOIN LATERAL (
    SELECT CASE p_trigger
      WHEN 'os.status_alterado' THEN s.payload->'serviceOrders'
      WHEN 'orcamento.status_alterado' THEN s.payload->'moduleRecords'->'Orçamentos'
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
 ) existing
 UNION ALL
 SELECT DISTINCT item->>'id', ''::text, ''::text
 FROM proar_state s
 CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.payload->'projects')='array' THEN s.payload->'projects' ELSE '[]'::jsonb END) item
 WHERE p_trigger='obra.criada' AND p_company ~ '^[a-zA-Z0-9_-]{1,80}$'
   AND s.id='workprojects-'||p_company AND s.payload->>'companyId'=p_company
   AND length(coalesce(item->>'id','')) BETWEEN 1 AND 200
$$;
CREATE OR REPLACE FUNCTION proar_automation_matches(p_def jsonb,p_status text,p_category text,p_previous text)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE WHEN count(*)=0 THEN false WHEN p_def->>'match'='any' THEN bool_or(ok) ELSE bool_and(ok) END
 FROM (
 SELECT CASE c->>'field'
   WHEN 'always' THEN true
   WHEN 'status' THEN coalesce(lower(btrim(p_status))=lower(btrim(c->>'equals')),false)
   WHEN 'category' THEN coalesce(lower(btrim(p_category))=lower(btrim(c->>'equals')),false)
   WHEN 'previousStatus' THEN coalesce(lower(btrim(p_previous))=lower(btrim(c->>'equals')),false)
   ELSE false END AS ok
 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_def->'conditions')='array' THEN p_def->'conditions' ELSE jsonb_build_array(p_def->'condition') END) c
 ) tests
$$;
CREATE OR REPLACE FUNCTION proar_automation_baseline(p_flow uuid,p_company text,p_trigger text)
RETURNS integer LANGUAGE plpgsql AS $$
DECLARE affected integer;
BEGIN
 IF p_trigger NOT IN ('os.status_alterado','orcamento.status_alterado') THEN RETURN 0; END IF;
 DELETE FROM proar_automation_status_seen WHERE flow_id=p_flow;
 INSERT INTO proar_automation_status_seen(flow_id,source_id,last_status)
 SELECT p_flow,source_id,source_status FROM proar_automation_sources(p_company,p_trigger);
 GET DIAGNOSTICS affected=ROW_COUNT;
 RETURN affected;
END $$;
CREATE OR REPLACE FUNCTION proar_automation_scan(p_company text)
RETURNS integer LANGUAGE plpgsql AS $$
DECLARE f record; source_row record; previous text; affected integer; total integer := 0;
BEGIN
 FOR f IN SELECT * FROM proar_automation_flows WHERE company_id=p_company AND enabled AND definition->>'trigger'<>'manual' ORDER BY id FOR UPDATE SKIP LOCKED
 LOOP
  IF f.definition->>'trigger' IN ('os.status_alterado','orcamento.status_alterado') THEN
   -- A missing record must not be treated as a transition when it reappears.
   DELETE FROM proar_automation_status_seen t WHERE t.flow_id=f.id AND NOT EXISTS (
    SELECT 1 FROM proar_automation_sources(p_company,f.definition->>'trigger') src WHERE src.source_id=t.source_id);
   FOR source_row IN SELECT * FROM proar_automation_sources(p_company,f.definition->>'trigger') LOOP
    SELECT last_status INTO previous FROM proar_automation_status_seen WHERE flow_id=f.id AND source_id=source_row.source_id;
    IF NOT FOUND THEN
     INSERT INTO proar_automation_status_seen VALUES(f.id,source_row.source_id,source_row.source_status);
     CONTINUE;
    END IF;
    IF lower(btrim(previous))=lower(btrim(source_row.source_status)) THEN CONTINUE; END IF;
    UPDATE proar_automation_status_seen SET last_status=source_row.source_status WHERE flow_id=f.id AND source_id=source_row.source_id;
    IF btrim(previous)='' OR btrim(source_row.source_status)='' OR NOT proar_automation_matches(f.definition,source_row.source_status,source_row.source_category,previous) THEN CONTINUE; END IF;
    INSERT INTO proar_automation_runs(company_id,flow_id,event_key,mode,status,title,detail,source_id,actor)
    VALUES(p_company,f.id,'transition:'||gen_random_uuid(),'live',
      CASE WHEN f.definition->'action'->>'kind'='approval' THEN 'awaiting_approval' ELSE 'pending_task' END,
      f.definition->'action'->>'title',f.definition->'action'->>'detail'||E'\nStatus observado: '||left(previous,120)||' → '||left(source_row.source_status,120),source_row.source_id,'system-cron');
    total:=total+1;
   END LOOP;
  ELSE
   WITH sources AS (SELECT * FROM proar_automation_sources(p_company,f.definition->>'trigger')),
   fresh AS (INSERT INTO proar_automation_seen(flow_id,source_id) SELECT f.id,source_id FROM sources ON CONFLICT DO NOTHING RETURNING source_id)
   INSERT INTO proar_automation_runs(company_id,flow_id,event_key,mode,status,title,detail,source_id,actor)
   SELECT p_company,f.id,'source:'||(f.definition->>'trigger')||':'||s.source_id,'live',
    CASE WHEN f.definition->'action'->>'kind'='approval' THEN 'awaiting_approval' ELSE 'pending_task' END,
    f.definition->'action'->>'title',f.definition->'action'->>'detail',s.source_id,'system-cron'
   FROM sources s JOIN fresh n USING(source_id)
   WHERE proar_automation_matches(f.definition,s.source_status,s.source_category,NULL)
   ON CONFLICT(flow_id,event_key) DO NOTHING;
   GET DIAGNOSTICS affected=ROW_COUNT; total:=total+affected;
  END IF;
 END LOOP;
 RETURN total;
END $$;
COMMIT;
