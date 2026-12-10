-- V9: catálogo fixo, agenda diária (cada execução exige aprovação) e presença do worker.
ALTER TABLE proar_rpa_jobs DROP CONSTRAINT IF EXISTS proar_rpa_jobs_kind_check;
ALTER TABLE proar_rpa_jobs ADD CONSTRAINT proar_rpa_jobs_kind_check CHECK(kind IN ('pncp_public_probe','bll_public_probe'));
CREATE TABLE IF NOT EXISTS proar_rpa_schedules (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 company_id text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('pncp_public_probe','bll_public_probe')),
 local_hour integer NOT NULL CHECK(local_hour BETWEEN 0 AND 23),
 enabled boolean NOT NULL DEFAULT false,
 last_day date,
 actor text NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(company_id,kind)
);
CREATE TABLE IF NOT EXISTS proar_rpa_schedule_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 company_id text NOT NULL,
 schedule_id uuid NOT NULL REFERENCES proar_rpa_schedules(id),
 actor text NOT NULL,
 enabled boolean NOT NULL,
 local_hour integer NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE proar_rpa_jobs ADD COLUMN IF NOT EXISTS schedule_id uuid REFERENCES proar_rpa_schedules(id);
ALTER TABLE proar_rpa_jobs ADD COLUMN IF NOT EXISTS scheduled_day date;
CREATE UNIQUE INDEX IF NOT EXISTS proar_rpa_schedule_occurrence ON proar_rpa_jobs(schedule_id,scheduled_day) WHERE schedule_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS proar_rpa_workers (
 company_id text NOT NULL,
 worker_id text NOT NULL CHECK(length(worker_id) BETWEEN 1 AND 80),
 version text NOT NULL CHECK(length(version) BETWEEN 1 AND 40),
 last_seen timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(company_id,worker_id)
);
CREATE OR REPLACE FUNCTION proar_rpa_save_schedule(p_company text,p_kind text,p_hour integer,p_enabled boolean,p_actor text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE sid uuid;
BEGIN
 IF p_kind NOT IN ('pncp_public_probe','bll_public_probe') OR p_hour NOT BETWEEN 0 AND 23 OR p_enabled IS NULL THEN RETURN NULL; END IF;
 INSERT INTO proar_rpa_schedules(company_id,kind,local_hour,enabled,actor,last_day)
 VALUES(p_company,p_kind,p_hour,p_enabled,p_actor,(now() AT TIME ZONE 'America/Sao_Paulo')::date)
 ON CONFLICT(company_id,kind) DO UPDATE SET local_hour=EXCLUDED.local_hour,enabled=EXCLUDED.enabled,actor=EXCLUDED.actor,
 last_day=CASE WHEN NOT proar_rpa_schedules.enabled AND EXCLUDED.enabled THEN EXCLUDED.last_day ELSE proar_rpa_schedules.last_day END,updated_at=now()
 RETURNING id INTO sid;
 INSERT INTO proar_rpa_schedule_audit(company_id,schedule_id,actor,enabled,local_hour) VALUES(p_company,sid,p_actor,p_enabled,p_hour);
 RETURN sid;
END;
$$;
CREATE OR REPLACE FUNCTION proar_rpa_schedule_tick(p_company text) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE s record; day_local date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; hour_local integer:=extract(hour FROM now() AT TIME ZONE 'America/Sao_Paulo'); n integer:=0; affected integer;
BEGIN
 FOR s IN SELECT * FROM proar_rpa_schedules WHERE company_id=p_company AND enabled AND local_hour<=hour_local AND (last_day IS NULL OR last_day<day_local) ORDER BY id FOR UPDATE SKIP LOCKED LOOP
  -- Do not accumulate a backlog of unresolved scheduled requests.
  IF NOT EXISTS(SELECT 1 FROM proar_rpa_jobs WHERE company_id=p_company AND schedule_id=s.id AND status IN ('awaiting_approval','queued','running')) THEN
   INSERT INTO proar_rpa_jobs(company_id,request_id,kind,actor,schedule_id,scheduled_day)
   VALUES(p_company,gen_random_uuid(),s.kind,'rpa-scheduler',s.id,day_local) ON CONFLICT DO NOTHING;
   GET DIAGNOSTICS affected=ROW_COUNT; n:=n+affected;
  END IF;
  UPDATE proar_rpa_schedules SET last_day=day_local,updated_at=now() WHERE id=s.id;
 END LOOP;
 RETURN n;
END;
$$;
CREATE OR REPLACE FUNCTION proar_rpa_heartbeat(p_company text,p_worker text,p_version text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 IF p_worker !~ '^[A-Za-z0-9_.-]{1,80}$' OR p_version !~ '^[A-Za-z0-9_.-]{1,40}$' THEN RETURN false; END IF;
 INSERT INTO proar_rpa_workers(company_id,worker_id,version) VALUES(p_company,p_worker,p_version)
 ON CONFLICT(company_id,worker_id) DO UPDATE SET version=EXCLUDED.version,last_seen=now();
 RETURN true;
END;
$$;
