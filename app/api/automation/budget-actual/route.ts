import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {comparisonPeriods} from "@/lib/automation-finance-period-comparison";
import {budgetActualSnapshot} from "@/lib/automation-budget-actual";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!hasPermission(s,"financeiro.visualizar")||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 const month=request.nextUrl.searchParams.get("month")??"";
 let b;try{b=comparisonPeriods("month",month).current;}catch{return reply({error:"Competência inválida."},400);}
 const [r]=await automationSql().query("SELECT payload->'moduleRecords'->'Financeiro' AS titles,(now() AT TIME ZONE 'America/Sao_Paulo')::date::text AS today FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1",[company]);
 if(!r||!Array.isArray(r.titles)||r.titles.length>10000)return reply({error:"Fonte financeira indisponível ou acima do limite."},503);
 if(b.from>String(r.today))return reply({error:"Competência ainda não iniciada."},400);
 return reply({snapshot:budgetActualSnapshot(r.titles,month,String(r.today)),observedAt:new Date().toISOString()});
}catch{return reply({error:"Consulta orçamentária indisponível."},503);}}
