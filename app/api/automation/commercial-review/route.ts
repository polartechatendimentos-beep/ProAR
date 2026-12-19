import {NextRequest,NextResponse} from "next/server";
import {hasPermission,sessionFromRequest} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {agendaToday} from "@/lib/agenda-calendar";
import {commercialReview} from "@/lib/commercial-review";

export const runtime="nodejs";
export const dynamic="force-dynamic";

const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});

export async function GET(request:NextRequest){
 try{
  const session=sessionFromRequest(request),company=primaryAutomationCompany();
  if(!session||session.role!=="Administrador"||session.companyId!==company||!hasPermission(session,"comercial.editar")||!hasPermission(session,"os.visualizar")||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito à administração da empresa habilitada."},403);
  const [row]=await automationSql().query("SELECT payload->'moduleRecords'->'Orçamentos' AS quotes,payload->'moduleRecords'->'Vendas' AS sales,payload->'serviceOrders' AS orders,payload->'moduleRecords'->'PMOC' AS plans,payload->'customers' AS customers FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1",[company]);
  if(!row)return reply({error:"Base comercial não identificada para esta empresa."},503);
  return reply({...commercialReview(row,agendaToday(),request.nextUrl.searchParams.get("monthRate"),hasPermission(session,"fiscal.consultar")),teamGoalsEnabled:process.env.PROAR_COMMERCIAL_TEAM_GOALS_ENABLED==="true"});
 }catch{return reply({error:"Consulta comercial indisponível. Atualize e tente novamente."},503);}
}
