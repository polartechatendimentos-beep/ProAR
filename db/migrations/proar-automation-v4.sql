-- V4: atribuição real por login, escalonamento único de SLA e fila pessoal.
ALTER TABLE proar_automation_runs ADD COLUMN IF NOT EXISTS assignee text;
ALTER TABLE proar_automation_runs ADD COLUMN IF NOT EXISTS escalate_to text;
ALTER TABLE proar_automation_runs ADD COLUMN IF NOT EXISTS escalated_at timestamptz;
CREATE INDEX IF NOT EXISTS proar_automation_assignee_idx ON proar_automation_runs(company_id,assignee,status,due_at) WHERE mode='live';
CREATE OR REPLACE FUNCTION proar_automation_employee_directory(p_company text)
RETURNS TABLE(username text,display_name text,can_approve boolean) LANGUAGE sql STABLE AS $$
 WITH employees AS (
  SELECT lower(btrim(e->>'employeeUsername')) AS login,e
  FROM proar_state s CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.payload->'moduleRecords'->'Funcionários')='array' THEN s.payload->'moduleRecords'->'Funcionários' ELSE '[]'::jsonb END) e
  WHERE s.id=p_company AND coalesce(s.payload->>'_companyId',p_company)=p_company
   AND nullif(btrim(e->>'employeeUsername'),'') IS NOT NULL
 ), unique_employees AS (
  SELECT login FROM employees GROUP BY login HAVING count(*)=1
 )
 SELECT x.login,coalesce(nullif(x.e->>'name',''),x.login),
  coalesce(x.e->>'employeeRole'='Administrador',false) OR
  coalesce((x.e->'employeePermissions'->'Aprovações') ? 'Aprovar',false)
 FROM employees x JOIN unique_employees u USING(login)
 WHERE lower(btrim(x.e->>'status'))='ativo'
$$;
CREATE OR REPLACE FUNCTION proar_automation_assign_run() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE step jsonb; wanted text; backup text;
BEGIN
 IF NEW.mode<>'live' OR NEW.process_id IS NULL THEN RETURN NEW; END IF;
 SELECT steps->(NEW.step_no-1) INTO step FROM proar_automation_processes WHERE id=NEW.process_id AND company_id=NEW.company_id;
 wanted:=nullif(lower(btrim(step->>'assignee')),'');
 backup:=nullif(lower(btrim(step->>'escalateTo')),'');
 SELECT username INTO NEW.assignee FROM proar_automation_employee_directory(NEW.company_id) WHERE username=wanted AND (NEW.status<>'awaiting_approval' OR can_approve);
 SELECT username INTO NEW.escalate_to FROM proar_automation_employee_directory(NEW.company_id) WHERE username=backup AND (NEW.status<>'awaiting_approval' OR can_approve);
 IF NEW.escalate_to IS NOT DISTINCT FROM NEW.assignee THEN NEW.escalate_to:=NULL; END IF;
 RETURN NEW;
END;
$$;
CREATE OR REPLACE TRIGGER proar_automation_run_assignment BEFORE INSERT ON proar_automation_runs FOR EACH ROW EXECUTE FUNCTION proar_automation_assign_run();
CREATE OR REPLACE FUNCTION proar_automation_escalate(p_company text) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN
 WITH candidates AS (
  SELECT r.id FROM proar_automation_runs r
  JOIN proar_automation_employee_directory(p_company) e ON e.username=r.escalate_to AND (r.status<>'awaiting_approval' OR e.can_approve)
  WHERE r.company_id=p_company AND r.mode='live' AND r.status IN ('pending_task','awaiting_approval')
   AND r.due_at<now() AND r.escalated_at IS NULL AND r.escalate_to IS DISTINCT FROM r.assignee
  ORDER BY r.due_at,r.id LIMIT 100 FOR UPDATE OF r SKIP LOCKED
 )
 UPDATE proar_automation_runs r SET assignee=r.escalate_to,escalated_at=now(),actor='system-sla',updated_at=now()
 FROM candidates c WHERE r.id=c.id AND r.company_id=p_company;
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN n;
END;
$$;
-- Lock the process before the run, matching the engine lock order. Recheck the current
-- assignment under lock so a racing escalation cannot authorize a former assignee.
CREATE OR REPLACE FUNCTION proar_automation_resolve_assigned(p_company text,p_run uuid,p_decision text,p_actor text,p_admin boolean,p_approval_permission boolean)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE r record; pid uuid; allowed boolean;
BEGIN
 SELECT process_id INTO pid FROM proar_automation_runs WHERE id=p_run AND company_id=p_company AND mode='live';
 IF NOT FOUND THEN RETURN false; END IF;
 IF pid IS NOT NULL THEN PERFORM id FROM proar_automation_processes WHERE id=pid AND company_id=p_company FOR UPDATE; END IF;
 SELECT * INTO r FROM proar_automation_runs WHERE id=p_run AND company_id=p_company AND mode='live' FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF NOT p_admin THEN
  IF r.assignee IS DISTINCT FROM lower(btrim(p_actor)) THEN RETURN false; END IF;
  SELECT (p_decision='complete' OR (p_approval_permission AND can_approve)) INTO allowed
  FROM proar_automation_employee_directory(p_company) WHERE username=r.assignee;
  IF allowed IS DISTINCT FROM true THEN RETURN false; END IF;
 END IF;
 RETURN proar_automation_resolve(p_company,p_run,p_decision,p_actor);
END;
$$;
CREATE OR REPLACE FUNCTION proar_automation_reassign(p_company text,p_run uuid,p_username text,p_actor text)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE r record; target text;
BEGIN
 SELECT * INTO r FROM proar_automation_runs WHERE id=p_run AND company_id=p_company AND mode='live' AND status IN ('pending_task','awaiting_approval') FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF nullif(btrim(p_username),'') IS NOT NULL THEN
  SELECT username INTO target FROM proar_automation_employee_directory(p_company) WHERE username=lower(btrim(p_username)) AND (r.status<>'awaiting_approval' OR can_approve);
  IF target IS NULL THEN RETURN false; END IF;
 END IF;
 UPDATE proar_automation_runs SET assignee=target,actor=p_actor,updated_at=now() WHERE id=r.id AND company_id=p_company;
 RETURN true;
END;
$$;
