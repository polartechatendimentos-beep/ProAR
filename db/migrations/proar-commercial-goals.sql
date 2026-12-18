-- Commercial goals, separate from automation engine migration numbering.
-- Append-only monthly versions. No changes to financial, quote, employee or sales rows.
CREATE TABLE IF NOT EXISTS proar_commercial_goal_revisions (
 company_id text NOT NULL,
 goal_month text NOT NULL CHECK(goal_month ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'),
 revision integer NOT NULL CHECK(revision>0),
 goals jsonb NOT NULL CHECK(jsonb_typeof(goals)='object'),
 actor text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(company_id,goal_month,revision)
);
