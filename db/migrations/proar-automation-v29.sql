-- V29: isolated immediate checkout tests. No sale, title, stock or ledger writes.
ALTER TABLE proar_btg_pix_sandbox ADD COLUMN IF NOT EXISTS pdv_test_hash text CHECK(pdv_test_hash IS NULL OR pdv_test_hash ~ '^[a-f0-9]{64}$');
CREATE OR REPLACE FUNCTION proar_btg_pix_begin_pdv(p_company text,p_request uuid,p_hash text,p_cents bigint,p_bank text,p_actor text)
RETURNS TABLE(charge_id uuid,created boolean) LANGUAGE plpgsql AS $$
DECLARE cid uuid;
BEGIN
 IF p_hash IS NULL OR p_hash !~ '^[a-f0-9]{64}$' OR p_cents IS NULL OR p_cents NOT BETWEEN 1 AND 100000000 OR p_bank IS DISTINCT FROM '30306294000145' THEN RETURN; END IF;
 INSERT INTO proar_btg_pix_sandbox(company_id,request_id,reference,amount_cents,bank_company,actor,pdv_test_hash)
 VALUES(p_company,p_request,'TESTE-PDV-'||p_request::text,p_cents,p_bank,p_actor,p_hash)
 ON CONFLICT DO NOTHING RETURNING id INTO cid;
 IF cid IS NOT NULL THEN RETURN QUERY SELECT cid,true; RETURN; END IF;
 RETURN QUERY SELECT s.id,false FROM proar_btg_pix_sandbox s WHERE s.company_id=p_company AND s.request_id=p_request AND s.pdv_test_hash=p_hash AND s.amount_cents=p_cents AND s.bank_company=p_bank AND s.actor=p_actor AND s.title_id IS NULL;
END;
$$;
