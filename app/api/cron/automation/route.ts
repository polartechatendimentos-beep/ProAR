import { NextRequest,NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { automationSql,primaryAutomationCompany } from "@/lib/automation-production";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
export async function GET(request:NextRequest){
  const secret=process.env.CRON_SECRET;
  const a=Buffer.from(request.headers.get("authorization")||""),b=Buffer.from("Bearer "+(secret||""));
  if(!secret||a.length!==b.length||!timingSafeEqual(a,b))return NextResponse.json({error:"Não autorizado."},{status:401});
  try{const sql=automationSql();const company=primaryAutomationCompany();const rows=await sql.query("SELECT proar_automation_scan($1) AS created",[company]);const escalated=await sql.query("SELECT proar_automation_escalate($1) AS n",[company]);const robot=process.env.PROAR_AUTOMATION_ROBOT_DAILY==="true"?await sql.query("SELECT proar_automation_robot($1,\'daily:\'||to_char((now() AT TIME ZONE \'America/Sao_Paulo\')::date,\'YYYY-MM-DD\'),\'system-robot\') AS n",[company]):[];return NextResponse.json({success:true,created:rows[0]?.created,escalated:escalated[0]?.n,robot:robot[0]?.n??0});}
  catch(error){console.error("AUTOMATION_CRON",error instanceof Error?error.name:"error");return NextResponse.json({error:"Falha no processamento."},{status:503});}
}
