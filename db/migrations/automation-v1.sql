-- Execute em ambiente de homologação antes do deploy. Não executado automaticamente.
BEGIN;
CREATE TABLE IF NOT EXISTS automation_flows (
  id serial PRIMARY KEY,
  company_id integer NOT NULL,
  name text NOT NULL,
  trigger text NOT NULL,
  condition jsonb NOT NULL,
  action jsonb NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  created_by integer NOT NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS automation_runs (
  id serial PRIMARY KEY,
  company_id integer NOT NULL,
  flow_id integer NOT NULL REFERENCES automation_flows(id),
  event_key text NOT NULL,
  mode text NOT NULL,
  status text NOT NULL,
  title text NOT NULL,
  detail text NOT NULL,
  actor_id integer,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS automation_runs_flow_event_unique ON automation_runs(flow_id,event_key);
COMMIT;
