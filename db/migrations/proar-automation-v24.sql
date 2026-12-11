-- V24: link sandbox charges to existing receivables without writing to the ledger.
ALTER TABLE proar_btg_pix_sandbox ADD COLUMN IF NOT EXISTS title_id text;
CREATE UNIQUE INDEX IF NOT EXISTS proar_btg_pix_sandbox_one_title ON proar_btg_pix_sandbox(company_id,title_id) WHERE title_id IS NOT NULL;
CREATE OR REPLACE FUNCTION proar_btg_receivable_candidates(p_company text)
RETURNS TABLE(title_id text,title text,balance_cents bigint) LANGUAGE sql STABLE AS $$
 WITH source AS (
 SELECT r,count(*) OVER (PARTITION BY r->>'id') AS duplicates
 FROM proar_state s CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.payload->'moduleRecords'->'Financeiro')='array' THEN s.payload->'moduleRecords'->'Financeiro' ELSE '[]'::jsonb END) r
 WHERE s.id=p_company AND s.payload->>'_companyId'=p_company
 ), valid AS (
 SELECT r,CASE WHEN jsonb_typeof(r->'value')='number' AND (r->'settledValue' IS NULL OR jsonb_typeof(r->'settledValue')='number')
 THEN round((r->>'value')::numeric*100)-round(coalesce((r->>'settledValue')::numeric,0)*100) END AS cents
 FROM source WHERE duplicates=1 AND r->>'transactionType'='Receber'
 AND r->>'status' IN ('Em aberto','Recebida parcialmente','Vencida')
 AND length(coalesce(r->>'id','')) BETWEEN 1 AND 200
 )
 SELECT r->>'id',left(coalesce(r->>'name','Título financeiro'),200),CASE WHEN cents BETWEEN 1 AND 100000000 THEN cents::bigint END
 FROM valid WHERE cents BETWEEN 1 AND 100000000
$$;
CREATE OR REPLACE FUNCTION proar_btg_pix_begin_linked(p_company text,p_request uuid,p_title text,p_cents bigint,p_bank text,p_actor text)
RETURNS TABLE(charge_id uuid,created boolean) LANGUAGE plpgsql AS $$
DECLARE cid uuid; ref text;
BEGIN
 IF p_bank IS DISTINCT FROM '30306294000145' OR p_cents IS NULL OR p_cents NOT BETWEEN 1 AND 100000000 OR length(coalesce(p_title,'')) NOT BETWEEN 1 AND 200 THEN RETURN; END IF;
 -- A retry must keep the identical request and amount, even if the title changed meanwhile.
 RETURN QUERY SELECT s.id,false FROM proar_btg_pix_sandbox s WHERE s.company_id=p_company AND s.request_id=p_request AND s.title_id=p_title AND s.amount_cents=p_cents AND s.bank_company=p_bank;
 IF FOUND THEN RETURN; END IF;
 PERFORM 1 FROM proar_state WHERE id=p_company AND payload->>'_companyId'=p_company FOR SHARE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM proar_btg_receivable_candidates(p_company) c WHERE c.title_id=p_title AND c.balance_cents=p_cents) THEN RETURN; END IF;
 ref:='TESTE-TITULO-'||encode(sha256(convert_to(p_title,'UTF8')),'hex');
 INSERT INTO proar_btg_pix_sandbox(company_id,request_id,reference,amount_cents,bank_company,actor,title_id)
 VALUES(p_company,p_request,ref,p_cents,p_bank,p_actor,p_title)
 ON CONFLICT DO NOTHING RETURNING id INTO cid;
 IF cid IS NOT NULL THEN RETURN QUERY SELECT cid,true; RETURN; END IF;
 RETURN QUERY SELECT s.id,false FROM proar_btg_pix_sandbox s WHERE s.company_id=p_company AND s.request_id=p_request AND s.title_id=p_title AND s.amount_cents=p_cents AND s.bank_company=p_bank;
END;
$$;
CREATE TABLE IF NOT EXISTS proar_btg_pix_sandbox_history (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, company_id text NOT NULL,
 charge_id uuid NOT NULL REFERENCES proar_btg_pix_sandbox(id),
 old_status text,new_status text NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION proar_btg_pix_history_append() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' THEN
 INSERT INTO proar_btg_pix_sandbox_history(company_id,charge_id,new_status) VALUES(NEW.company_id,NEW.id,NEW.status);
 ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
 INSERT INTO proar_btg_pix_sandbox_history(company_id,charge_id,old_status,new_status) VALUES(NEW.company_id,NEW.id,OLD.status,NEW.status);
 END IF;
 RETURN NEW;
END;
$$;
CREATE OR REPLACE TRIGGER proar_btg_pix_history_trigger AFTER INSERT OR UPDATE OF status ON proar_btg_pix_sandbox FOR EACH ROW EXECUTE FUNCTION proar_btg_pix_history_append();
