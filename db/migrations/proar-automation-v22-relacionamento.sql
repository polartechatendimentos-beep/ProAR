-- V22: assistive customer lifecycle, no external contact or automatic financial action.
CREATE TABLE IF NOT EXISTS proar_lifecycle_feedback (
 company_id text NOT NULL, order_id text NOT NULL, customer_id text NOT NULL, request_id uuid NOT NULL,
 score smallint NOT NULL CHECK(score BETWEEN 1 AND 5),
 channel text NOT NULL CHECK(channel IN ('whatsapp','phone','email','in_person')),
 actor text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(company_id,order_id), UNIQUE(company_id,request_id)
);
CREATE OR REPLACE FUNCTION proar_lifecycle_candidates(p_company text)
RETURNS TABLE(kind text,source_id text,customer_id text,eligible boolean,reason text,due_date date,balance numeric,score smallint)
LANGUAGE sql STABLE AS $$
 WITH state AS (
 SELECT payload FROM proar_state WHERE id=p_company AND coalesce(payload->>'_companyId',p_company)=p_company
 ), orders AS (
 SELECT o, count(*) OVER(PARTITION BY o->>'id') AS copies FROM state s CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.payload->'serviceOrders')='array' THEN s.payload->'serviceOrders' ELSE '[]'::jsonb END) o
 ), titles AS (
 SELECT r, count(*) OVER(PARTITION BY r->>'id') AS copies FROM state s CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.payload->'moduleRecords'->'Financeiro')='array' THEN s.payload->'moduleRecords'->'Financeiro' ELSE '[]'::jsonb END) r
 ), customers AS (
 SELECT c->>'id' AS cid,count(*) AS copies FROM state s CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.payload->'customers')='array' THEN s.payload->'customers' ELSE '[]'::jsonb END) c GROUP BY c->>'id'
 ), items AS (
 SELECT DISTINCT ON (o.o->>'id') 'feedback'::text AS kind,o.o->>'id' AS source_id,o.o->>'customerId' AS customer_id,
 CASE WHEN o.copies<>1 THEN 'duplicate' WHEN c.copies IS DISTINCT FROM 1 OR nullif(btrim(o.o->>'customerId'),'') IS NULL THEN 'unlinked' WHEN f.order_id IS NOT NULL AND f.customer_id IS DISTINCT FROM o.o->>'customerId' THEN 'changed_customer' WHEN f.order_id IS NOT NULL THEN 'recorded' ELSE 'review' END AS reason,
 NULL::date AS due_date,NULL::numeric AS balance,CASE WHEN f.customer_id=o.o->>'customerId' THEN f.score ELSE NULL END AS score
 FROM orders o LEFT JOIN customers c ON c.cid=o.o->>'customerId' LEFT JOIN proar_lifecycle_feedback f ON f.company_id=p_company AND f.order_id=o.o->>'id'
 WHERE lower(btrim(o.o->>'status')) IN ('concluída','concluído','concluida','concluido') AND length(coalesce(o.o->>'id','')) BETWEEN 1 AND 200
 ORDER BY o.o->>'id'
 ), billing AS (
 SELECT DISTINCT ON (t.r->>'id') 'billing'::text AS kind,t.r->>'id' AS source_id,t.r->>'customerId' AS customer_id,
 CASE WHEN t.copies<>1 THEN 'duplicate' WHEN t.r->>'transactionType' IS DISTINCT FROM 'Receber' THEN 'direction' WHEN lower(btrim(coalesce(t.r->>'status',''))) NOT IN ('em aberto','recebida parcialmente','recebido parcialmente') THEN 'status' WHEN c.copies IS DISTINCT FROM 1 OR nullif(btrim(t.r->>'customerId'),'') IS NULL THEN 'unlinked' ELSE 'review' END AS reason,
 d.due_date,d.balance,NULL::smallint AS score
 FROM titles t JOIN proar_automation_finance_due(p_company) d ON d.source_id=t.r->>'id' AND d.direction='Receber' AND d.days_left<0 LEFT JOIN customers c ON c.cid=t.r->>'customerId'
 WHERE length(coalesce(t.r->>'id','')) BETWEEN 1 AND 200 ORDER BY t.r->>'id'
 )
 SELECT i.kind,i.source_id,i.customer_id,i.reason='review',i.reason,i.due_date,i.balance,i.score FROM items i
 UNION ALL SELECT b.kind,b.source_id,b.customer_id,b.reason='review',b.reason,b.due_date,b.balance,b.score FROM billing b
$$;
CREATE OR REPLACE FUNCTION proar_lifecycle_record_feedback(p_company text,p_order text,p_customer text,p_request uuid,p_score integer,p_channel text,p_actor text)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE prior record; saved text;
BEGIN
 IF p_score IS NULL OR p_score NOT BETWEEN 1 AND 5 OR p_channel IS NULL OR p_channel NOT IN ('whatsapp','phone','email','in_person') OR p_request IS NULL OR nullif(btrim(p_actor),'') IS NULL THEN RETURN 'invalid'; END IF;
 IF NOT EXISTS(SELECT 1 FROM proar_lifecycle_candidates(p_company) c WHERE c.kind='feedback' AND c.source_id=p_order AND c.customer_id=p_customer AND c.reason IN ('review','recorded')) THEN RETURN 'blocked'; END IF;
 INSERT INTO proar_lifecycle_feedback(company_id,order_id,customer_id,request_id,score,channel,actor)
 VALUES(p_company,p_order,p_customer,p_request,p_score,p_channel,p_actor) ON CONFLICT DO NOTHING RETURNING order_id INTO saved;
 IF saved IS NOT NULL THEN RETURN 'saved'; END IF;
 SELECT * INTO prior FROM proar_lifecycle_feedback WHERE company_id=p_company AND order_id=p_order;
 IF FOUND AND prior.customer_id=p_customer AND prior.request_id=p_request AND prior.score=p_score AND prior.channel=p_channel AND prior.actor=p_actor THEN RETURN 'replay'; END IF;
 RETURN 'conflict';
END;
$$;
