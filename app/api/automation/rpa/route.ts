import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function access(request:NextRequest){
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.companyId!==company||s.role!=="Administrador"||!(await validateCompanyAccess(company)).ok)return null;
 return {company,actor:s.username};
}
export async function GET(request:NextRequest){
 try{
 const a=await access(request);if(!a)return reply({error:"Acesso restrito."},403);
 const sql=automationSql();
 const [jobs,audit,schedules,workers,scheduleAudit,templates]=await Promise.all([
 sql.query('SELECT id,kind,status,attempts,actor,approved_by AS "approvedBy",result,batch_id AS "batchId",batch_step AS "batchStep",proar_rpa_waiting_predecessor(company_id,id) AS "waitingPredecessor",(SELECT replacement_id FROM proar_rpa_recoveries r WHERE r.company_id=j.company_id AND r.original_id=j.id) AS "replacementId", (status=\'failed\' AND NOT EXISTS(SELECT 1 FROM proar_rpa_batches b WHERE b.id=j.batch_id AND b.company_id=j.company_id AND b.execution_mode=\'sequential\') AND NOT EXISTS(SELECT 1 FROM proar_rpa_recoveries r WHERE r.company_id=j.company_id AND (r.original_id=j.id OR r.replacement_id=j.id))) AS "canRecover",schedule_id AS "scheduleId",scheduled_day::text AS "scheduledDay",created_at AS "createdAt",updated_at AS "updatedAt" FROM proar_rpa_jobs j WHERE company_id=$1 ORDER BY created_at DESC LIMIT 100',[a.company]),
 sql.query('SELECT id,job_id AS "jobId",status,actor,attempts,created_at AS "createdAt" FROM proar_rpa_audit WHERE company_id=$1 ORDER BY id DESC LIMIT 100',[a.company]),
 sql.query('SELECT id,kind,local_hour AS "localHour",enabled,last_day::text AS "lastDay" FROM proar_rpa_schedules WHERE company_id=$1 ORDER BY kind',[a.company]),
 sql.query('SELECT worker_id AS "workerId",version,last_seen AS "lastSeen",last_seen>now()-interval \'5 minutes\' AS online FROM proar_rpa_workers WHERE company_id=$1 ORDER BY last_seen DESC LIMIT 50',[a.company]),
 sql.query('SELECT id,schedule_id AS "scheduleId",actor,enabled,local_hour AS "localHour",created_at AS "createdAt" FROM proar_rpa_schedule_audit WHERE company_id=$1 ORDER BY id DESC LIMIT 100',[a.company]),sql.query('SELECT id,name,steps,execution_mode AS "executionMode",actor,created_at AS "createdAt" FROM proar_rpa_templates WHERE company_id=$1 ORDER BY created_at DESC LIMIT 100',[a.company])]);
 return reply({jobs,audit,schedules,workers,scheduleAudit,templates,workerConfigured:(process.env.PROAR_RPA_WORKER_SECRET||"").length>=32});
 }catch{return reply({error:"Fila RPA indisponível."},503);}
}
export async function POST(request:NextRequest){
 try{
 const a=await access(request);if(!a||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Acesso restrito."},403);
 const raw=await request.text();if(raw.length>2000)return reply({error:"Solicitação muito grande."},413);
 let body;try{body=JSON.parse(raw);}catch{return reply({error:"Solicitação inválida."},400);}
 if(!body||typeof body!=="object")return reply({error:"Solicitação inválida."},400);
 const sql=automationSql();
 if(body.operation==="recover"){
  if(!uuid(body.id)||typeof body.reason!=="string"||body.reason.trim().length<5||body.reason.trim().length>1000)return reply({error:"Informe a justificativa da recuperação."},400);
  const [r]=await sql.query("SELECT proar_rpa_recover($1,$2::uuid,$3,$4) AS id",[a.company,body.id,body.reason,a.actor]);
  return r?.id?reply({success:true,id:r.id}):reply({error:"Recuperação não permitida para esta tarefa."},409);
 }
 if(body.operation==="template_create"){
  if((body.executionMode!==undefined&&!["independent","sequential"].includes(body.executionMode))||typeof body.name!=="string"||body.name.trim().length<3||body.name.trim().length>100||!Array.isArray(body.steps)||body.steps.length<1||body.steps.length>8||body.steps.some((s:unknown)=>s!=="pncp_public_probe"&&s!=="bll_public_probe"))return reply({error:"Modelo inválido."},400);
  const [r]=await sql.query("SELECT proar_rpa_template_create_mode($1,$2,$3::jsonb,$4,$5) AS id",[a.company,body.name,JSON.stringify(body.steps),body.executionMode??"independent",a.actor]);return r?.id?reply({success:true,id:r.id}):reply({error:"Modelo inválido."},400);
 }
 if(body.operation==="template_enqueue"){
  if(!uuid(body.templateId)||!uuid(body.requestId))return reply({error:"Modelo inválido."},400);
  const [r]=await sql.query("SELECT proar_rpa_template_enqueue($1,$2::uuid,$3::uuid,$4) AS id",[a.company,body.templateId,body.requestId,a.actor]);return r?.id?reply({success:true,id:r.id}):reply({error:"Modelo indisponível."},409);
 }
 if(body.operation==="schedule"){
  if(!["pncp_public_probe","bll_public_probe"].includes(body.kind)||!Number.isInteger(body.localHour)||body.localHour<0||body.localHour>23||typeof body.enabled!=="boolean")return reply({error:"Agenda inválida."},400);
  const rows=await sql.query("SELECT proar_rpa_save_schedule($1,$2,$3,$4,$5) AS id",[a.company,body.kind,body.localHour,body.enabled,a.actor]);
  return rows[0]?.id?reply({success:true}):reply({error:"Agenda inválida."},400);
 }
 if(body.operation==="enqueue"){
  if(!["pncp_public_probe","bll_public_probe"].includes(body.kind)||!uuid(body.requestId))return reply({error:"Operação não permitida."},400);
  const rows=await sql.query("INSERT INTO proar_rpa_jobs(company_id,request_id,kind,actor) VALUES($1,$2::uuid,$3,$4) ON CONFLICT(company_id,request_id) DO NOTHING RETURNING id",[a.company,body.requestId,body.kind,a.actor]);
  return reply({success:true,created:rows.length>0});
 }
 if(!uuid(body.id)||!["approve","cancel"].includes(body.operation))return reply({error:"Operação inválida."},400);
 const rows=await sql.query("SELECT proar_rpa_decide($1,$2::uuid,$3,$4) AS ok",[a.company,body.id,body.operation,a.actor]);
 return rows[0]?.ok?reply({success:true}):reply({error:"Tarefa não disponível para esta decisão."},409);
 }catch{return reply({error:"Não foi possível atualizar a fila."},503);}
}
