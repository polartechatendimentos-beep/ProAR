-- Executar APÓS automation-v1.sql, primeiro em homologação.
BEGIN;
CREATE TABLE IF NOT EXISTS automation_events (
  id serial PRIMARY KEY,
  company_id integer NOT NULL,
  "trigger" text NOT NULL,
  event_key text NOT NULL,
  payload jsonb NOT NULL,
  actor_id integer,
  status text NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamp NOT NULL DEFAULT now(),
  last_error text,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS automation_events_company_key_unique ON automation_events(company_id,event_key);
CREATE INDEX IF NOT EXISTS automation_events_pending_idx ON automation_events(status,next_attempt_at);
CREATE OR REPLACE FUNCTION proar_enqueue_automation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  row_data jsonb := to_jsonb(NEW);
  event_name text := TG_ARGV[0];
  targets jsonb;
BEGIN
  SELECT jsonb_agg(id ORDER BY id) INTO targets
  FROM automation_flows
  WHERE company_id = NEW.company_id AND "trigger" = event_name AND enabled;
  IF targets IS NULL THEN RETURN NEW; END IF;
  INSERT INTO automation_events(company_id,"trigger",event_key,payload)
  VALUES (NEW.company_id,event_name,event_name || ':' || NEW.id::text,
    jsonb_build_object('sourceId',NEW.id,'flowIds',targets,
      'status',coalesce(row_data->>'status',row_data->>'situacao'),
      'cidade',row_data->>'cidade','uf',row_data->>'uf',
      'risco',row_data->>'risco','tipo',row_data->>'tipo'))
  ON CONFLICT(company_id,event_key) DO NOTHING;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS proar_automation_created ON works;
CREATE TRIGGER proar_automation_created AFTER INSERT ON works FOR EACH ROW EXECUTE FUNCTION proar_enqueue_automation('obra.criada');
DROP TRIGGER IF EXISTS proar_automation_created ON licitacoes;
CREATE TRIGGER proar_automation_created AFTER INSERT ON licitacoes FOR EACH ROW EXECUTE FUNCTION proar_enqueue_automation('licitacao.criada');
DROP TRIGGER IF EXISTS proar_automation_created ON licitacao_documents;
CREATE TRIGGER proar_automation_created AFTER INSERT ON licitacao_documents FOR EACH ROW EXECUTE FUNCTION proar_enqueue_automation('documento.cadastrado');
DROP TRIGGER IF EXISTS proar_automation_created ON licitacao_checklist_items;
CREATE TRIGGER proar_automation_created AFTER INSERT ON licitacao_checklist_items FOR EACH ROW EXECUTE FUNCTION proar_enqueue_automation('checklist.criado');
COMMIT;
