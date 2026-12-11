-- V7: CRM em leitura, entrada de integração e robô de diagnóstico operacional.
CREATE TABLE IF NOT EXISTS proar_automation_integration_events (
 company_id text NOT NULL,event_id text NOT NULL,status text NOT NULL,category text NOT NULL,
 received_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(company_id,event_id)
);
CREATE TABLE IF NOT EXISTS proar_automation_robot_reports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id text NOT NULL,
 job_key text NOT NULL,report jsonb NOT NULL,actor text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(company_id,job_key)
);
CREATE OR REPLACE FUNCTION proar_automation_metrics(p_company text) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object(
 'activeFlows',(SELECT count(*) FROM proar_automation_flows WHERE company_id=p_company AND enabled),
 'tasks',(SELECT count(*) FROM proar_automation_runs WHERE company_id=p_company AND mode='live' AND status='pending_task'),
 'approvals',(SELECT count(*) FROM proar_automation_runs WHERE company_id=p_company AND mode='live' AND status='awaiting_approval'),
 'overdue',(SELECT count(*) FROM proar_automation_runs WHERE company_id=p_company AND mode='live' AND status IN ('pending_task','awaiting_approval') AND due_at<now()),
 'completed',(SELECT count(*) FROM proar_automation_runs WHERE company_id=p_company AND mode='live' AND status='completed'),
 'completedOnTime',(SELECT count(*) FROM proar_automation_runs WHERE company_id=p_company AND mode='live' AND status='completed' AND due_at IS NOT NULL AND updated_at<=due_at),
 'completedWithSla',(SELECT count(*) FROM proar_automation_runs WHERE company_id=p_company AND mode='live' AND status='completed' AND due_at IS NOT NULL),
 'expiredDocuments',(SELECT count(*) FROM proar_automation_deadlines(p_company) WHERE days_left<0 AND kind<>'contract'),
 'expiringContracts',(SELECT count(*) FROM proar_automation_deadlines(p_company) WHERE days_left<=30 AND kind='contract'),
 'overdueReceivables',(SELECT count(*) FROM proar_automation_finance_due(p_company) WHERE direction='Receber' AND days_left<0),
 'overduePayables',(SELECT count(*) FROM proar_automation_finance_due(p_company) WHERE direction='Pagar' AND days_left<0),
 'reconciliation',(SELECT count(*) FROM proar_automation_reconciliation(p_company)),
 'crmPendingFollowups',(SELECT count(*) FROM proar_state WHERE id LIKE 'chatdesk:%' AND payload->>'companyId'=p_company AND payload->'followUpTask'->>'status'='Pendente'),
 'crmOpen',(SELECT count(*) FROM proar_state WHERE id LIKE 'chatdesk:%' AND payload->>'companyId'=p_company AND payload->>'stage' IN ('Novo contato','Em atendimento','Orçamento','Aguardando cliente')),
 'integrationEvents',(SELECT count(*) FROM proar_automation_integration_events WHERE company_id=p_company)
 )
$$;
CREATE OR REPLACE FUNCTION proar_automation_robot(p_company text,p_job text,p_actor text) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN
 IF p_job !~ '^(daily:[0-9]{4}-[0-9]{2}-[0-9]{2}|manual:[0-9a-f-]{36})$' THEN RETURN 0; END IF;
 INSERT INTO proar_automation_robot_reports(company_id,job_key,report,actor)
 VALUES(p_company,p_job,proar_automation_metrics(p_company),p_actor)
 ON CONFLICT(company_id,job_key) DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN n;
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
  ) q ORDER BY q.source_id,q.source_status,q.source_category
$$;



