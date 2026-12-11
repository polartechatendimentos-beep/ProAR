-- V17: observational health monitoring, no external notifications or automatic repair.
CREATE TABLE IF NOT EXISTS proar_automation_health (
 company_id text PRIMARY KEY,
 run_token uuid NOT NULL,
 last_started_at timestamptz NOT NULL,
 last_finished_at timestamptz,
 last_success_at timestamptz,
 status text NOT NULL CHECK(status IN ('running','success','failed')),
 failure_stage text CHECK(failure_stage IN ('scan','escalate','report','schedule')),
 completed_cycles bigint NOT NULL DEFAULT 0,
 failed_cycles bigint NOT NULL DEFAULT 0
);
CREATE OR REPLACE FUNCTION proar_health_begin(p_company text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE token uuid:=gen_random_uuid();
BEGIN
 INSERT INTO proar_automation_health(company_id,run_token,last_started_at,status) VALUES(p_company,token,clock_timestamp(),'running')
 ON CONFLICT(company_id) DO UPDATE SET run_token=EXCLUDED.run_token,last_started_at=EXCLUDED.last_started_at,last_finished_at=NULL,status='running',failure_stage=NULL;
 RETURN token;
END;
$$;
CREATE OR REPLACE FUNCTION proar_health_finish(p_company text,p_token uuid,p_success boolean,p_stage text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 IF p_success IS NULL OR (NOT p_success AND (p_stage IS NULL OR p_stage NOT IN ('scan','escalate','report','schedule'))) THEN RETURN false; END IF;
 UPDATE proar_automation_health SET status=CASE WHEN p_success THEN 'success' ELSE 'failed' END,
 last_finished_at=clock_timestamp(),last_success_at=CASE WHEN p_success THEN clock_timestamp() ELSE last_success_at END,
 failure_stage=CASE WHEN p_success THEN NULL ELSE p_stage END,
 completed_cycles=completed_cycles+1,failed_cycles=failed_cycles+CASE WHEN p_success THEN 0 ELSE 1 END
 WHERE company_id=p_company AND run_token=p_token AND status='running';
 RETURN FOUND;
END;
$$;
CREATE OR REPLACE FUNCTION proar_health_signals(p_company text)
RETURNS TABLE(code text,severity text,total bigint) LANGUAGE sql STABLE AS $$
 SELECT 'overdue_tasks','warning',count(*) FROM proar_automation_runs WHERE company_id=p_company AND mode='live' AND status IN ('pending_task','awaiting_approval') AND due_at<now()
 UNION ALL
 SELECT 'delayed_processes','warning',count(*) FROM proar_automation_processes WHERE company_id=p_company AND finished_at IS NULL AND active_run IS NULL AND next_at<now()-interval '15 minutes'
 UNION ALL
 SELECT 'rpa_failed','warning',count(*) FROM proar_rpa_jobs WHERE company_id=p_company AND status='failed' AND updated_at>now()-interval '24 hours'
 UNION ALL
 SELECT 'rpa_expired_lease','warning',count(*) FROM proar_rpa_jobs WHERE company_id=p_company AND status='running' AND lease_until<=now()
 UNION ALL
 SELECT 'rpa_waiting_worker','warning',count(*) FROM proar_rpa_jobs j WHERE j.company_id=p_company AND j.status='queued' AND j.approved_by IS NOT NULL AND j.next_at<now()-interval '15 minutes'
 AND NOT proar_rpa_waiting_predecessor(p_company,j.id)
 UNION ALL
 SELECT 'rpa_recent_workers','info',count(*) FROM proar_rpa_workers WHERE company_id=p_company AND last_seen>now()-interval '5 minutes'
 UNION ALL
 SELECT 'outbound_uncertain','warning',count(*) FROM proar_automation_outbox WHERE company_id=p_company AND (status='uncertain' OR (status='sending' AND updated_at<now()-interval '5 minutes'))
 UNION ALL
 SELECT 'outbound_failed','warning',count(*) FROM proar_automation_outbox WHERE company_id=p_company AND status='failed' AND updated_at>now()-interval '24 hours'
 UNION ALL
 SELECT 'active_flows','info',count(*) FROM proar_automation_flows WHERE company_id=p_company AND enabled
$$;
