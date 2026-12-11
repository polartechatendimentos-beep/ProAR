-- V26: resolve explicit financial origins; never generate a new financial title.
CREATE OR REPLACE FUNCTION proar_btg_receivable_origins(p_company text)
RETURNS TABLE(title_id text,title text,balance_cents bigint,origin_kind text,origin_id text,budget_id text) LANGUAGE sql STABLE AS $$
 WITH company AS (
 SELECT payload FROM proar_state WHERE id=p_company AND payload->>'_companyId'=p_company
 ), titles AS (
 SELECT c.title_id,c.title,c.balance_cents,r,payload
 FROM company
 CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(payload->'moduleRecords'->'Financeiro')='array' THEN payload->'moduleRecords'->'Financeiro' ELSE '[]'::jsonb END) r
 JOIN proar_btg_receivable_candidates(p_company) c ON c.title_id=r->>'id'
 WHERE nullif(r->>'purchaseId','') IS NULL AND nullif(r->>'empenhoId','') IS NULL
 ), resolved AS (
 SELECT t.*,s.n sale_count,s.item sale,o.n os_count,o.item os
 FROM titles t
 CROSS JOIN LATERAL (
 SELECT count(*) n,(jsonb_agg(v)->0) item FROM jsonb_array_elements(CASE WHEN jsonb_typeof(t.payload->'moduleRecords'->'Vendas')='array' THEN t.payload->'moduleRecords'->'Vendas' ELSE '[]'::jsonb END) v WHERE v->>'id'=nullif(t.r->>'saleId','')
 ) s
 CROSS JOIN LATERAL (
 SELECT count(*) n,(jsonb_agg(v)->0) item FROM jsonb_array_elements(CASE WHEN jsonb_typeof(t.payload->'serviceOrders')='array' THEN t.payload->'serviceOrders' ELSE '[]'::jsonb END) v WHERE v->>'id'=nullif(t.r->>'serviceOrderId','')
 ) o
 WHERE NOT(nullif(t.r->>'saleId','') IS NOT NULL AND nullif(t.r->>'serviceOrderId','') IS NOT NULL)
 ), origins AS (
 SELECT r.*,
 CASE WHEN nullif(r.r->>'saleId','') IS NOT NULL THEN 'sale' WHEN nullif(r.r->>'serviceOrderId','') IS NOT NULL THEN 'service_order' ELSE 'finance' END AS kind,
 coalesce(nullif(r.r->>'saleId',''),nullif(r.r->>'serviceOrderId',''),r.title_id) AS origin,
 coalesce(nullif(r.sale->>'sourceBudgetId',''),nullif(r.os->>'sourceBudgetId','')) AS source_budget
 FROM resolved r
 WHERE (nullif(r.r->>'saleId','') IS NULL OR (r.sale_count=1 AND r.sale->>'status'='Pedido confirmado'))
 AND (nullif(r.r->>'serviceOrderId','') IS NULL OR (r.os_count=1 AND coalesce(r.os->>'status','') ~* '^conclu[ií]da$'))
 )
 SELECT o.title_id,o.title,o.balance_cents,o.kind,o.origin,
 CASE WHEN b.n=1 AND ((o.kind='sale' AND b.status='Convertido em pedido') OR (o.kind='service_order' AND b.status='Convertido em OS')) THEN o.source_budget END
 FROM origins o
 CROSS JOIN LATERAL (
 SELECT count(*) n,min(v->>'status') status FROM jsonb_array_elements(CASE WHEN jsonb_typeof(o.payload->'moduleRecords'->'Orçamentos')='array' THEN o.payload->'moduleRecords'->'Orçamentos' ELSE '[]'::jsonb END) v WHERE v->>'id'=o.source_budget
 ) b
$$;
