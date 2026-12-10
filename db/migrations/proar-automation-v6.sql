-- V6: automação financeira consultiva; não movimenta valores.
CREATE OR REPLACE FUNCTION proar_automation_finance_due(p_company text)
RETURNS TABLE(source_id text,title text,direction text,due_date date,days_left integer,band text,balance numeric)
LANGUAGE sql STABLE AS $$
 WITH titles AS (
 SELECT r,proar_automation_date(coalesce(nullif(r->>'dueDate',''),r->>'date')) due,
 CASE WHEN r->>'transactionType'='Pagar' OR concat(r->>'name',' ',r->>'category') ~* 'pagar|compra|fornecedor' THEN 'Pagar' ELSE 'Receber' END direction
 FROM proar_state s CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.payload->'moduleRecords'->'Financeiro')='array' THEN s.payload->'moduleRecords'->'Financeiro' ELSE '[]'::jsonb END) r
 WHERE s.id=p_company AND coalesce(s.payload->>'_companyId',p_company)=p_company
 AND length(coalesce(r->>'id','')) BETWEEN 1 AND 200 AND coalesce(r->>'status','') !~* 'cancelad|^(paga|recebida|liquidada|quitada)$'
 AND jsonb_typeof(r->'value')='number' AND (r->'settledValue' IS NULL OR jsonb_typeof(r->'settledValue')='number')
 ), normalized AS (
 SELECT DISTINCT ON (r->>'id') r->>'id' source_id,left(coalesce(r->>'name','Título financeiro'),200) title,direction,due AS due_date,
 due-(now() AT TIME ZONE 'America/Sao_Paulo')::date AS days_left,
 greatest(0,round((r->>'value')::numeric,2)-round(coalesce((r->>'settledValue')::numeric,0),2)) balance
 FROM titles WHERE due IS NOT NULL ORDER BY r->>'id',due DESC
 )
 SELECT source_id,title,direction,due_date,days_left,
 CASE WHEN days_left<0 THEN 'Vencido' WHEN days_left=0 THEN 'Vence hoje' WHEN days_left<=7 THEN 'Até 7 dias' WHEN days_left<=30 THEN 'Até 30 dias' ELSE 'Em dia' END, balance
 FROM normalized WHERE balance>0
$$;
CREATE OR REPLACE FUNCTION proar_automation_reconciliation(p_company text)
RETURNS TABLE(source_id text,kind text) LANGUAGE sql STABLE AS $$
 SELECT DISTINCT m->>'id',m->>'kind'
 FROM proar_state s CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.payload->'moduleRecords'->'Razão financeiro')='array' THEN s.payload->'moduleRecords'->'Razão financeiro' ELSE '[]'::jsonb END) m
 WHERE s.id=p_company AND coalesce(s.payload->>'_companyId',p_company)=p_company AND m->>'kind' IN ('Baixa','Estorno')
 AND length(coalesce(m->>'id','')) BETWEEN 1 AND 200 AND nullif(m->>'accountId','') IS NOT NULL
 AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(s.payload->'moduleRecords'->'Conciliações')='array' THEN s.payload->'moduleRecords'->'Conciliações' ELSE '[]'::jsonb END) c WHERE c->>'movementId'=m->>'id')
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
  ) q ORDER BY q.source_id,q.source_status,q.source_category
$$;



