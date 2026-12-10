import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 const sql=automationSql(),[health,signals]=await Promise.all([
 sql.query('SELECT status,last_started_at AS "lastStartedAt",last_finished_at AS "lastFinishedAt",last_success_at AS "lastSuccessAt",failure_stage AS "failureStage",completed_cycles::text AS "completedCycles",failed_cycles::text AS "failedCycles",last_started_at<now()-interval \'15 minutes\' AS stale FROM proar_automation_health WHERE company_id=$1',[company]),
 sql.query("SELECT code,severity,total::text AS total FROM proar_health_signals($1)",[company])
 ]);
 return reply({health:health[0]??null,signals,workerConfigured:(process.env.PROAR_RPA_WORKER_SECRET||"").length>=32,observedAt:new Date().toISOString()});
 }catch{return reply({error:"Monitoramento indisponível."},503);}
}
