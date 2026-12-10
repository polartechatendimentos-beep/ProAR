-- ProAR: piloto PolarTech. Migração aditiva, sem alterações em tabelas operacionais.
CREATE TABLE IF NOT EXISTS proar_automation_flows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id text NOT NULL,
  definition jsonb NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS proar_automation_flows_company_idx ON proar_automation_flows(company_id,enabled);
CREATE TABLE IF NOT EXISTS proar_automation_seen (
  flow_id uuid NOT NULL REFERENCES proar_automation_flows(id),
  source_id text NOT NULL,
  PRIMARY KEY(flow_id,source_id)
);
CREATE TABLE IF NOT EXISTS proar_automation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id text NOT NULL,
  flow_id uuid NOT NULL REFERENCES proar_automation_flows(id),
  event_key text NOT NULL,
  mode text NOT NULL CHECK(mode IN ('test','live')),
  status text NOT NULL CHECK(status IN ('ignored','simulated','pending_task','awaiting_approval','completed','rejected')),
  title text NOT NULL,
  detail text NOT NULL,
  source_id text,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(flow_id,event_key)
);
CREATE INDEX IF NOT EXISTS proar_automation_runs_company_idx ON proar_automation_runs(company_id,created_at DESC);

CREATE OR REPLACE FUNCTION proar_automation_sources(p_company text,p_trigger text)
RETURNS TABLE(source_id text, source_status text, source_category text)
LANGUAGE sql STABLE AS $$
  SELECT DISTINCT ON (item->>'id') item->>'id',coalesce(item->>'status',''),coalesce(item->>'category','')
  FROM proar_state s
  CROSS JOIN LATERAL (
    SELECT CASE p_trigger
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
  affected integer;
  total integer := 0;
BEGIN
  FOR f IN SELECT * FROM proar_automation_flows
    WHERE company_id=p_company AND enabled AND definition->>'trigger'<>'manual'
    ORDER BY id FOR UPDATE SKIP LOCKED
  LOOP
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
  RETURN total;
END;
$$;
