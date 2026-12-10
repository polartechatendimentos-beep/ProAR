import {NextRequest,NextResponse} from "next/server";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {validateCompanyAccess} from "@/lib/company-access";
import {verifyIntegration,parseIntegration} from "@/lib/automation-integration";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:NextRequest){
 const reply=(body:unknown,status:number)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
 try{
  const secret=process.env.PROAR_AUTOMATION_WEBHOOK_SECRET||"";
  if(secret.length<32)return reply({error:"Integração não configurada."},503);
  const size=Number(request.headers.get("content-length")||0);if(size>4096)return reply({error:"Evento muito grande."},413);
  const raw=await request.text();if(Buffer.byteLength(raw)>4096)return reply({error:"Evento muito grande."},413);
  if(!verifyIntegration(raw,request.headers.get("x-proar-timestamp")||"",request.headers.get("x-proar-signature")||"",secret))return reply({error:"Assinatura inválida."},401);
  let event;try{event=parseIntegration(raw);}catch{return reply({error:"Evento inválido."},422);}
  const company=primaryAutomationCompany();if(!(await validateCompanyAccess(company)).ok)return reply({error:"Empresa indisponível."},403);
  const rows=await automationSql().query("INSERT INTO proar_automation_integration_events(company_id,event_id,status,category) VALUES($1,$2,$3,$4) ON CONFLICT(company_id,event_id) DO NOTHING RETURNING event_id",[company,event.id,event.status,event.category]);
  return reply({accepted:true,duplicate:rows.length===0},202);
 }catch(error){console.error("AUTOMATION_WEBHOOK",error instanceof Error?error.name:"error");return reply({error:"Falha ao receber evento."},503);}
}
