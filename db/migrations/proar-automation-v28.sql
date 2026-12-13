-- V28: authenticated sandbox webhook hints. Never changes payment state or ledger.
CREATE TABLE IF NOT EXISTS proar_btg_sandbox_webhook_events (
 company_id text NOT NULL, correlation_id text NOT NULL, charge_id uuid NOT NULL REFERENCES proar_btg_pix_sandbox(id),
 event_kind text NOT NULL CHECK(event_kind IN ('instant-collection.paid','instant-collection.unlinked')),
 webhook_id uuid NOT NULL, received_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(company_id,correlation_id)
);
CREATE OR REPLACE FUNCTION proar_btg_sandbox_webhook_receive(p_company text,p_webhook uuid,p_correlation text,p_event text,p_bank text,p_bank_id text,p_tx text,p_location text,p_cents bigint)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE cid uuid; old_event record;
BEGIN
 IF p_bank IS DISTINCT FROM '30306294000145' OR p_event IS NULL OR p_event NOT IN ('instant-collection.paid','instant-collection.unlinked') OR p_webhook IS NULL OR p_correlation IS NULL OR p_correlation !~ '^[A-Za-z0-9_.:-]{1,128}$' OR p_cents IS NULL OR p_cents NOT BETWEEN 1 AND 100000000 THEN RETURN 'invalid'; END IF;
 SELECT id INTO cid FROM proar_btg_pix_sandbox WHERE company_id=p_company AND bank_company=p_bank AND bank_id=p_bank_id AND tx_id=p_tx AND location_id=p_location AND amount_cents=p_cents FOR UPDATE;
 IF NOT FOUND THEN RETURN 'unmatched'; END IF;
 INSERT INTO proar_btg_sandbox_webhook_events(company_id,correlation_id,charge_id,event_kind,webhook_id)
 VALUES(p_company,p_correlation,cid,p_event,p_webhook) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN
  SELECT * INTO old_event FROM proar_btg_sandbox_webhook_events WHERE company_id=p_company AND correlation_id=p_correlation;
  RETURN CASE WHEN old_event.charge_id=cid AND old_event.event_kind=p_event AND old_event.webhook_id=p_webhook THEN 'duplicate' ELSE 'conflict' END;
 END IF;
 -- Advance only an already authorized, bounded polling job. Never turn polling on.
 UPDATE proar_btg_pix_sandbox SET poll_next_at=least(coalesce(poll_next_at,now()),now())
 WHERE company_id=p_company AND id=cid AND poll_enabled AND status IN ('active','review') AND poll_attempts<12 AND poll_failures<3 AND created_at>now()-interval '2 hours'
 AND (poll_lease_until IS NULL OR poll_lease_until<=now()) AND poll_result IS DISTINCT FROM 'error';
 RETURN 'accepted';
END;
$$;
