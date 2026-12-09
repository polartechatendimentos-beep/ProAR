-- Run only in isolated homologation with v1 and v2 installed; always rollback.
BEGIN;
DO $test$
DECLARE
 c text := 'automation-test-'||replace(gen_random_uuid()::text,'-','');
 other_company text := c||'-other';
 f uuid; w uuid; result_count integer; d jsonb;
BEGIN
 INSERT INTO proar_state(id,payload,updated_at,updated_by) VALUES
 (c,jsonb_build_object('_companyId',c,'serviceOrders','[{"id":"os-1","status":"Aberta","category":"Manutenção"}]'::jsonb),now(),'fixture'),
 ('workprojects-'||c,jsonb_build_object('companyId',c,'projects','[{"id":"obra-1"}]'::jsonb),now(),'fixture'),
 ('workprojects-'||other_company,jsonb_build_object('companyId',other_company,'projects','[{"id":"foreign"}]'::jsonb),now(),'fixture');

 d := '{"name":"Transição","trigger":"os.status_alterado","condition":{"field":"status","equals":"Concluída"},"conditions":[{"field":"previousStatus","equals":"Aberta"},{"field":"status","equals":"Concluída"}],"match":"all","action":{"kind":"task","title":"Conferir OS","detail":""},"enabled":true}'::jsonb;
 -- Same baseline pattern as API: creation and baseline in one statement.
 WITH saved AS (
  INSERT INTO proar_automation_flows(company_id,definition,enabled,actor)
  VALUES(c,d,true,'fixture') RETURNING id,definition,enabled
 ), baseline AS (
  INSERT INTO proar_automation_seen(flow_id,source_id)
  SELECT saved.id,src.source_id FROM saved CROSS JOIN LATERAL proar_automation_sources(c,saved.definition->>'trigger') src
  ON CONFLICT DO NOTHING
 )
 SELECT saved.id,proar_automation_baseline(saved.id,c,saved.definition->>'trigger') INTO f,result_count FROM saved;
 IF result_count<>1 THEN RAISE EXCEPTION 'Baseline de transição incorreto'; END IF;
 IF proar_automation_scan(c)<>0 THEN RAISE EXCEPTION 'Tarefa retroativa'; END IF;

 UPDATE proar_state SET payload=jsonb_set(payload,'{serviceOrders,0,status}','"Concluída"'::jsonb) WHERE id=c;
 IF proar_automation_scan(c)<>1 THEN RAISE EXCEPTION 'Transição ausente'; END IF;
 IF proar_automation_scan(c)<>0 THEN RAISE EXCEPTION 'Transição duplicada'; END IF;
 UPDATE proar_state SET payload=jsonb_set(payload,'{serviceOrders,0,status}','"Aberta"'::jsonb) WHERE id=c;
 IF proar_automation_scan(c)<>0 THEN RAISE EXCEPTION 'Condição E ignorada'; END IF;
 UPDATE proar_state SET payload=jsonb_set(payload,'{serviceOrders,0,status}','"Concluída"'::jsonb) WHERE id=c;
 IF proar_automation_scan(c)<>1 THEN RAISE EXCEPTION 'Nova ocorrência não detectada'; END IF;
 IF (SELECT count(*) FROM proar_automation_runs WHERE flow_id=f AND company_id=c)<>2 THEN RAISE EXCEPTION 'Histórico incorreto'; END IF;

 UPDATE proar_automation_flows SET enabled=false WHERE id=f;
 UPDATE proar_state SET payload=jsonb_set(payload,'{serviceOrders,0,status}','"Aberta"'::jsonb) WHERE id=c;
 IF proar_automation_scan(c)<>0 THEN RAISE EXCEPTION 'Fluxo pausado executado'; END IF;
 UPDATE proar_state SET payload=jsonb_set(payload,'{serviceOrders,0,status}','"Concluída"'::jsonb) WHERE id=c;
 UPDATE proar_automation_flows SET enabled=true WHERE id=f;
 PERFORM proar_automation_baseline(f,c,'os.status_alterado');
 IF proar_automation_scan(c)<>0 THEN RAISE EXCEPTION 'Reativação retroativa'; END IF;

 INSERT INTO proar_automation_flows(company_id,definition,enabled,actor)
 VALUES(c,'{"name":"Obra","trigger":"obra.criada","condition":{"field":"always","equals":""},"action":{"kind":"task","title":"Revisar","detail":""},"enabled":true}'::jsonb,true,'fixture') RETURNING id INTO w;
 INSERT INTO proar_automation_seen(flow_id,source_id) SELECT w,source_id FROM proar_automation_sources(c,'obra.criada');
 IF proar_automation_scan(c)<>0 THEN RAISE EXCEPTION 'Obra retroativa ou vazamento'; END IF;
 UPDATE proar_state SET payload=jsonb_set(payload,'{projects}',(payload->'projects')||'[{"id":"obra-2"}]'::jsonb) WHERE id='workprojects-'||c;
 IF proar_automation_scan(c)<>1 THEN RAISE EXCEPTION 'Nova obra ausente'; END IF;
 IF proar_automation_scan(c)<>0 THEN RAISE EXCEPTION 'Nova obra duplicada'; END IF;
 IF EXISTS(SELECT 1 FROM proar_automation_runs WHERE flow_id=w AND source_id<>'obra-2') THEN RAISE EXCEPTION 'Obra de origem inválida'; END IF;
 IF NOT proar_automation_matches(jsonb_set(d,'{match}','"any"'::jsonb),'Concluída','',NULL) THEN RAISE EXCEPTION 'Condição OU incorreta'; END IF;
 IF proar_automation_matches(d,'Concluída','',NULL) THEN RAISE EXCEPTION 'Status anterior ausente aceito'; END IF;
 IF NOT proar_automation_matches('{"condition":{"field":"status","equals":" aberta "}}'::jsonb,'ABERTA','',NULL) THEN RAISE EXCEPTION 'Regra antiga incompatível'; END IF;
 RAISE NOTICE 'Automação v2: verificações SQL aprovadas.';
END $test$;
ROLLBACK;
