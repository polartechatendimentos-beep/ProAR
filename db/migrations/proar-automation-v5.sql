-- V5: prazos de documentos e contratos existentes, sem copiar arquivos nem cadastros.
CREATE OR REPLACE FUNCTION proar_automation_date(p_value text) RETURNS date LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE d date;
BEGIN
 IF p_value IS NULL OR p_value !~ '^\d{4}-\d{2}-\d{2}$' THEN RETURN NULL; END IF;
 BEGIN d:=p_value::date; EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN RETURN NULL; END;
 IF to_char(d,'YYYY-MM-DD')<>p_value THEN RETURN NULL; END IF;
 RETURN d;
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
  ) q ORDER BY q.source_id,q.source_status,q.source_category
$$;



