import { NextRequest,NextResponse } from "next/server";
import { validateCompanyAccess } from "@/lib/company-access";
import { timingSafeEqual } from "node:crypto";
import { automationSql,primaryAutomationCompany } from "@/lib/automation-production";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
export async function GET(request:NextRequest){
  const secret=process.env.CRON_SECRET;
  const a=Buffer.from(request.headers.get("authorization")||""),b=Buffer.from("Bearer "+(secret||""));
  if(!secret||a.length!==b.length||!timingSafeEqual(a,b))return NextResponse.json({error:"Não autorizado."},{status:401});
  const company=primaryAutomationCompany();
  let token:string|undefined,stage="scan";
  try{
    const sql=automationSql();
    if(!(await validateCompanyAccess(company)).ok)return NextResponse.json({error:"Empresa indisponível."},{status:403});
    // Telemetry must not stop the existing processing queue.
    try{const [health]=await sql.query("SELECT proar_health_begin($1) AS token",[company]);if(typeof health?.token==="string")token=health.token;}catch{console.warn("AUTOMATION_HEALTH_BEGIN");}
    const rows=await sql.query("SELECT proar_automation_scan($1) AS created",[company]);
    stage="escalate";
    const escalated=await sql.query("SELECT proar_automation_escalate($1) AS n",[company]);
    stage="report";
    const robot=process.env.PROAR_AUTOMATION_ROBOT_DAILY==="true"?await sql.query("SELECT proar_automation_robot($1,'daily:'||to_char((now() AT TIME ZONE 'America/Sao_Paulo')::date,'YYYY-MM-DD'),'system-robot') AS n",[company]):[];
    stage="schedule";
    const scheduled=await sql.query("SELECT proar_rpa_schedule_tick($1) AS n",[company]);
    if(token)try{await sql.query("SELECT proar_health_finish($1,$2::uuid,true,NULL)",[company,token]);}catch{console.warn("AUTOMATION_HEALTH_FINISH");}
    return NextResponse.json({success:true,created:rows[0]?.created,escalated:escalated[0]?.n,robot:robot[0]?.n??0,scheduled:scheduled[0]?.n??0});
  }catch(error){
    if(token)try{await automationSql().query("SELECT proar_health_finish($1,$2::uuid,false,$3)",[company,token,stage]);}catch{console.warn("AUTOMATION_HEALTH_FINISH");}
    console.error("AUTOMATION_CRON",error instanceof Error?error.name:"error");
    return NextResponse.json({error:"Falha no processamento."},{status:503});
  }
}
