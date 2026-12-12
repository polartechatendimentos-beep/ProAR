-- V22: sandbox BTG Pix charges, isolated from real financial records.
CREATE TABLE IF NOT EXISTS proar_btg_pix_sandbox (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id text NOT NULL, request_id uuid NOT NULL,
 reference text NOT NULL, amount_cents bigint NOT NULL CHECK(amount_cents BETWEEN 1 AND 100000000),
 bank_company text NOT NULL CHECK(bank_company ~ '^[0-9]{14}$'),
 status text NOT NULL DEFAULT 'creating' CHECK(status IN ('creating','active','paid','uncertain','review')),
 bank_id text, tx_id text, location_id text, emv text, end_to_end text,
 actor text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(company_id,request_id), UNIQUE(company_id,reference), UNIQUE(company_id,bank_id), UNIQUE(company_id,tx_id), UNIQUE(company_id,end_to_end)
);
CREATE OR REPLACE FUNCTION proar_btg_pix_begin(p_company text,p_request uuid,p_reference text,p_cents bigint,p_bank text,p_actor text)
RETURNS TABLE(charge_id uuid,created boolean) LANGUAGE plpgsql AS $$
DECLARE cid uuid;
BEGIN
 IF length(btrim(coalesce(p_reference,''))) NOT BETWEEN 3 AND 100 OR p_cents NOT BETWEEN 1 AND 100000000 OR p_bank !~ '^[0-9]{14}$' THEN RETURN; END IF;
 INSERT INTO proar_btg_pix_sandbox(company_id,request_id,reference,amount_cents,bank_company,actor)
 VALUES(p_company,p_request,btrim(p_reference),p_cents,p_bank,p_actor) ON CONFLICT DO NOTHING RETURNING id INTO cid;
 IF cid IS NOT NULL THEN RETURN QUERY SELECT cid,true; RETURN; END IF;
 RETURN QUERY SELECT s.id,false FROM proar_btg_pix_sandbox s WHERE s.company_id=p_company AND s.request_id=p_request AND s.reference=btrim(p_reference) AND s.amount_cents=p_cents AND s.bank_company=p_bank;
END;
$$;
CREATE OR REPLACE FUNCTION proar_btg_pix_created(p_company text,p_id uuid,p_bank_id text,p_tx text,p_location text,p_emv text)
RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 IF length(coalesce(p_bank_id,'')) NOT BETWEEN 1 AND 100 OR length(coalesce(p_tx,'')) NOT BETWEEN 1 AND 100 OR length(coalesce(p_location,'')) NOT BETWEEN 1 AND 100 OR length(coalesce(p_emv,'')) NOT BETWEEN 20 AND 2048 THEN RETURN false; END IF;
 UPDATE proar_btg_pix_sandbox SET bank_id=p_bank_id,tx_id=p_tx,location_id=p_location,emv=p_emv,status='active',updated_at=now() WHERE company_id=p_company AND id=p_id AND status='creating';
 RETURN FOUND;
END;
$$;
CREATE OR REPLACE FUNCTION proar_btg_pix_uncertain(p_company text,p_id uuid) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 UPDATE proar_btg_pix_sandbox SET status='uncertain',updated_at=now() WHERE company_id=p_company AND id=p_id AND status='creating';
 RETURN FOUND;
END;
$$;
CREATE OR REPLACE FUNCTION proar_btg_pix_observe(p_company text,p_id uuid,p_bank text,p_tx text,p_cents bigint,p_status text,p_e2e text)
RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 IF p_status NOT IN ('active','paid','review') OR (p_status='paid' AND length(coalesce(p_e2e,'')) NOT BETWEEN 8 AND 100) THEN RETURN false; END IF;
 UPDATE proar_btg_pix_sandbox SET status=p_status,end_to_end=CASE WHEN p_status='paid' THEN p_e2e ELSE NULL END,updated_at=now()
 WHERE company_id=p_company AND id=p_id AND bank_company=p_bank AND tx_id=p_tx AND amount_cents=p_cents AND status IN ('active','review');
 RETURN FOUND;
END;
$$;
