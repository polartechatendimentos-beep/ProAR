-- V108: homologação primeiro. Executar somente em janela autorizada.
CREATE TABLE IF NOT EXISTS proar_commercial_team_goal_revisions (
  company_id text NOT NULL CHECK (length(company_id) BETWEEN 1 AND 80),
  goal_month text NOT NULL CHECK (goal_month ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'),
  revision integer NOT NULL CHECK (revision > 0),
  goals jsonb NOT NULL CHECK (CASE WHEN jsonb_typeof(goals) = 'array' THEN jsonb_array_length(goals) <= 50 ELSE false END),
  actor text NOT NULL CHECK (length(actor) BETWEEN 1 AND 254),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id, goal_month, revision)
);
REVOKE ALL ON proar_commercial_team_goal_revisions FROM PUBLIC;
