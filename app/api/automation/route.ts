import { NextRequest,NextResponse } from "next/server";
import { sessionFromRequest } from "@/lib/permissions";
import { validateCompanyAccess } from "@/lib/company-access";
import { automationSql,primaryAutomationCompany,parseDefinition,matches,type Definition } from "@/lib/automation-production";
import {automationAiPaused,automationDraftInput} from "@/lib/automation-ai-governance";
import { automationAdvice } from "@/lib/automation-advice";
import { generateAutomationDraft } from "@/lib/automation-copilot";
import { randomUUID } from "node:crypto";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const fail=(error:string,status:number)=>reply({success:false,error},status);
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
async function access(request:NextRequest){
  const s=sessionFromRequest(request);
  const company=primaryAutomationCompany();
  if(!s||s.role!=="Administrador"||s.companyId!==company)return null;
  if(!(await validateCompanyAccess(company)).ok)return null;
  return {company,actor:s.username};
}
function sameOrigin(request:NextRequest){
  const origin=request.headers.get("origin");
  try{return !!origin&&new URL(origin).host===request.headers.get("host")&&new URL(origin).protocol==="https:";}catch{return false;}
}
type FlowRow={id:string;definition:Definition;enabled:boolean};
const flowView=(row:FlowRow)=>({...row.definition,id:row.id,enabled:row.enabled});
export async function GET(request:NextRequest){
  try{
    const a=await access(request);if(!a)return fail("Acesso restrito ao administrador da PolarTech.",403);
    const sql=automationSql();
    const [flows,runs,processes,audit,summary,transitions,employees,deadlines,financial,financialSummary,metrics,robots]=await Promise.all([
      sql.query("SELECT id,definition,enabled FROM proar_automation_flows WHERE company_id=$1 ORDER BY created_at DESC",[a.company]),
      sql.query('SELECT id,flow_id AS "flowId",mode,status,title,detail,source_id AS "sourceId",created_at AS "createdAt",due_at AS "dueAt",(due_at<now() AND status IN (\'pending_task\',\'awaiting_approval\')) AS overdue,responsible,assignee,escalate_to AS "escalateTo",escalated_at AS "escalatedAt",step_no AS "stepNo",process_id AS "processId" FROM proar_automation_runs WHERE company_id=$1 ORDER BY created_at DESC LIMIT 100',[a.company]),
      sql.query('SELECT id,flow_id AS "flowId",source_id AS "sourceId",branch,step_index+1 AS "stepNo",jsonb_array_length(steps) AS "stepCount",next_at AS "nextAt",finished_at AS "finishedAt",outcome FROM proar_automation_processes WHERE company_id=$1 ORDER BY created_at DESC LIMIT 100',[a.company]),
      sql.query('SELECT id,entity,entity_id AS "entityId",actor,after_value->>\'status\' AS status,created_at AS "createdAt" FROM proar_automation_audit WHERE company_id=$1 ORDER BY id DESC LIMIT 100',[a.company]),
      sql.query("SELECT count(*) FILTER(WHERE status='pending_task')::int AS tasks,count(*) FILTER(WHERE status='awaiting_approval')::int AS approvals,count(*) FILTER(WHERE status IN ('pending_task','awaiting_approval') AND due_at<now())::int AS overdue,count(*) FILTER(WHERE status='completed')::int AS completed FROM proar_automation_runs WHERE company_id=$1 AND mode='live'",[a.company]),
      sql.query('SELECT id,flow_id AS "flowId",source_id AS "sourceId",previous_status AS "previousStatus",next_status AS "nextStatus",observed_at AS "observedAt" FROM proar_automation_transitions WHERE company_id=$1 ORDER BY id DESC LIMIT 100',[a.company]),
      sql.query('SELECT username,display_name AS "displayName",can_approve AS "canApprove" FROM proar_automation_employee_directory($1) ORDER BY display_name',[a.company]),
      sql.query('SELECT kind,source_id AS "sourceId",title,category,due_date::text AS "dueDate",days_left AS "daysLeft",band FROM proar_automation_deadlines($1) ORDER BY due_date,kind,source_id LIMIT 500',[a.company]),
      sql.query('SELECT source_id AS "sourceId",title,direction,due_date::text AS "dueDate",days_left AS "daysLeft",band,balance::float8 AS balance FROM proar_automation_finance_due($1) ORDER BY due_date,source_id LIMIT 500',[a.company]),
      sql.query("SELECT coalesce(sum(balance) FILTER (WHERE direction='Receber'),0)::float8 AS receivable,coalesce(sum(balance) FILTER (WHERE direction='Pagar'),0)::float8 AS payable,coalesce(sum(balance) FILTER (WHERE direction='Receber' AND days_left<0),0)::float8 AS overdue,(SELECT count(*)::int FROM proar_automation_reconciliation($1)) AS reconciliation FROM proar_automation_finance_due($1)",[a.company]),
      sql.query("SELECT proar_automation_metrics($1) AS metrics",[a.company]),
      sql.query('SELECT id,job_key AS "jobKey",report,actor,created_at AS "createdAt" FROM proar_automation_robot_reports WHERE company_id=$1 ORDER BY created_at DESC LIMIT 30',[a.company])
    ]);
    return reply({success:true,flows:(flows as FlowRow[]).map(flowView),runs,processes,audit,summary:summary[0],transitions,employees,deadlines,financial,financialSummary:financialSummary[0],metrics:metrics[0]?.metrics,robots,aiPaused:automationAiPaused(process.env.PROAR_AUTOMATION_AI_PAUSED),aiConfigured:Boolean(process.env.OPENAI_API_KEY)&&!automationAiPaused(process.env.PROAR_AUTOMATION_AI_PAUSED),webhookConfigured:(process.env.PROAR_AUTOMATION_WEBHOOK_SECRET||"").length>=32,robotDaily:process.env.PROAR_AUTOMATION_ROBOT_DAILY==="true"});
  }catch(error){console.error("AUTOMATION_LIST",error instanceof Error?error.name:"error");return fail("Central temporariamente indisponível.",503);}
}
export async function POST(request:NextRequest){
  try{
    const a=await access(request);if(!a||!sameOrigin(request))return fail("Acesso administrativo não autorizado.",403);
    const raw=await request.text();if(raw.length>32000)return fail("Requisição grande demais.",413);
    let body:Record<string,unknown>;
    try{body=JSON.parse(raw);if(!body||typeof body!=="object"||Array.isArray(body))throw Error();}catch{return fail("Requisição inválida.",400);}
    if((body.operation==="draft_ai"||body.operation==="ai_advice")&&automationAiPaused(process.env.PROAR_AUTOMATION_AI_PAUSED))return fail("A IA da Central está pausada. Use um modelo local ou o editor manual.",503);
    if(body.operation==="draft_ai"){
      const input=automationDraftInput(body.description);
      if(!input.ok)return fail(input.error,400);
      try{return reply({success:true,draft:await generateAutomationDraft(a.company,input.description),reviewRequired:true});}
      catch{return fail("Não foi possível gerar um rascunho. Confira a credencial de IA ou use o editor manual.",503);}
    }
    const sql=automationSql();
    if(body.operation==="robot_report"){
      const key="manual:"+(uuid(body.requestId)?body.requestId:randomUUID());
      const rows=await sql.query("SELECT proar_automation_robot($1,$2,$3) AS created",[a.company,key,a.actor]);
      return reply({success:true,created:rows[0]?.created});
    }
    if(body.operation==="ai_advice"){
      if(!process.env.OPENAI_API_KEY)return fail("IA não configurada.",503);
      const [row]=await sql.query("SELECT proar_automation_metrics($1) AS metrics",[a.company]);
      return reply({success:true,advice:await automationAdvice(row.metrics as Record<string,unknown>)});
    }
    if(body.operation==="save"){
      let d:Definition;try{d=parseDefinition(body.definition);}catch{return fail("Fluxo inválido. Confira os campos.",400);}
      if(d.advanced){
        const directory=await sql.query("SELECT username,can_approve FROM proar_automation_employee_directory($1)",[a.company]);
        for(const step of [...d.advanced.onTrue,...d.advanced.onFalse]){
          for(const username of [step.assignee,step.escalateTo]){
            if(username&&!directory.some(e=>e.username===username&&(step.kind!=="approval"||e.can_approve===true)))return fail("Responsável ou substituto inválido para a etapa.",400);
          }
          if(step.escalateTo&&(!step.slaMinutes||step.escalateTo===step.assignee))return fail("Escalonamento exige prazo e substituto diferente.",400);
        }
      }
      let rows;
      if(body.id==null){
        rows=await sql.query(`WITH saved AS (
          INSERT INTO proar_automation_flows(company_id,definition,enabled,actor)
          VALUES($1,$2::jsonb,$3,$4) RETURNING id,definition,enabled
        ), baseline AS (
          INSERT INTO proar_automation_seen(flow_id,source_id)
          SELECT saved.id,s.source_id FROM saved CROSS JOIN LATERAL proar_automation_sources($1,saved.definition->>'trigger') s WHERE saved.enabled
          ON CONFLICT DO NOTHING
        ) SELECT * FROM saved`,[a.company,JSON.stringify(d),d.enabled,a.actor]);
      }else{
        if(!uuid(body.id))return fail("ID inválido.",400);
        rows=await sql.query(`WITH old AS (
          SELECT id,enabled FROM proar_automation_flows WHERE company_id=$1 AND id=$5::uuid AND definition->>'trigger'=$6 FOR UPDATE
        ), saved AS (
          UPDATE proar_automation_flows f SET definition=$2::jsonb,enabled=$3,actor=$4,updated_at=now()
          FROM old WHERE f.id=old.id RETURNING f.id,f.definition,f.enabled
        ), baseline AS (
          INSERT INTO proar_automation_seen(flow_id,source_id)
          SELECT saved.id,s.source_id FROM saved JOIN old USING(id) CROSS JOIN LATERAL proar_automation_sources($1,saved.definition->>'trigger') s
          WHERE saved.enabled AND NOT old.enabled ON CONFLICT DO NOTHING
        ) SELECT * FROM saved`,[a.company,JSON.stringify(d),d.enabled,a.actor,body.id,d.trigger]);
      }
      const row=rows[0] as FlowRow|undefined;return row?reply({success:true,flow:flowView(row)}):fail("Fluxo não encontrado ou gatilho alterado. Crie outro fluxo para mudar o gatilho.",409);
    }
    if(body.operation==="process_queue"){
      const rows=await sql.query("SELECT proar_automation_scan($1) AS created",[a.company]);const escalated=await sql.query("SELECT proar_automation_escalate($1) AS n",[a.company]);return reply({success:true,created:rows[0]?.created,escalated:escalated[0]?.n});
    }
    if(!uuid(body.id))return fail("ID inválido.",400);
    if(body.operation==="test"||body.operation==="run"){
      const test=body.operation==="test";
      const [f]=await sql.query("SELECT id,definition,enabled FROM proar_automation_flows WHERE company_id=$1 AND id=$2::uuid",[a.company,body.id]) as FlowRow[];
      if(!f)return fail("Fluxo não encontrado.",404);
      if(!test&&(!f.enabled||f.definition.trigger!=="manual"))return fail("Ative um fluxo manual.",409);
      const d=parseDefinition(f.definition);
      const payload={status:typeof body.status==="string"?body.status.slice(0,120):"",category:typeof body.category==="string"?body.category.slice(0,120):""};
      if(test&&d.fromStatus&&String(body.previousStatus??"").trim().toLowerCase()!==d.fromStatus.toLowerCase()){
        const eventKey="test:"+(uuid(body.requestId)?body.requestId:randomUUID());
        const rows=await sql.query("INSERT INTO proar_automation_runs(company_id,flow_id,event_key,mode,status,title,detail,actor) VALUES($1,$2::uuid,$3,'test','ignored',$4,'Status anterior não corresponde ao filtro.',$5) ON CONFLICT(flow_id,event_key) DO NOTHING RETURNING id",[a.company,body.id,eventKey,d.name,a.actor]);
        return reply({success:true,created:rows.length>0});
      }
      if(d.advanced){
        const event=(test?"test:":"manual:")+(uuid(body.requestId)?body.requestId:randomUUID());
        const rows=await sql.query("SELECT proar_automation_start($1,$2::uuid,$3,NULL,$4,$5,$6,$7) AS created",[a.company,body.id,event,payload.status,payload.category,a.actor,test]);
        if(!test)await sql.query("SELECT proar_automation_advance($1)",[a.company]);
        return reply({success:true,created:Number(rows[0]?.created||0)});
      }
      const status=!matches(d.condition,payload)?"ignored":test?"simulated":d.action.kind==="approval"?"awaiting_approval":"pending_task";
      const eventKey=(test?"test:":"manual:")+(uuid(body.requestId)?body.requestId:randomUUID());
      const rows=await sql.query(`INSERT INTO proar_automation_runs(company_id,flow_id,event_key,mode,status,title,detail,actor)
        SELECT $1,f.id,$3,$4,$5,$6,$7,$8 FROM proar_automation_flows f
        WHERE f.company_id=$1 AND f.id=$2::uuid AND ($4='test' OR (f.enabled AND f.definition->>'trigger'='manual'))
        ON CONFLICT(flow_id,event_key) DO NOTHING RETURNING id`,[a.company,body.id,eventKey,test?"test":"live",status,d.action.title,d.action.detail,a.actor]);
      return reply({success:true,created:rows.length>0});
    }
    if(body.operation==="reassign"){
      if(typeof body.username!=="string"||body.username.length>120)return fail("Responsável inválido.",400);
      const rows=await sql.query("SELECT proar_automation_reassign($1,$2::uuid,$3,$4) AS assigned",[a.company,body.id,body.username,a.actor]);
      return rows[0]?.assigned?reply({success:true}):fail("Tarefa ou responsável indisponível.",409);
    }
    if(body.operation==="resolve"){
      const decision=body.decision;
      if(!["approve","reject","complete"].includes(String(decision)))return fail("Decisão inválida.",400);
      const rows=await sql.query("SELECT proar_automation_resolve($1,$2::uuid,$3,$4) AS resolved",[a.company,body.id,decision,a.actor]);
      return rows[0]?.resolved?reply({success:true}):fail("Execução não disponível para esta decisão.",409);
    }
    return fail("Operação desconhecida.",400);
  }catch(error){console.error("AUTOMATION_WRITE",error instanceof Error?error.name:"error");return fail("Não foi possível processar a automação.",503);}
}
