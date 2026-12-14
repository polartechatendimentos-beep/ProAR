import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {reconciliationReview} from "@/lib/automation-reconciliation-review";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!hasPermission(s,"financeiro.visualizar")||!hasPermission(s,"financeiro.conciliar")||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 const p=request.nextUrl.searchParams,account=p.get("account")??"",from=p.get("from")??"",to=p.get("to")??"",page=Number(p.get("page")??"1");
 const [r]=await automationSql().query("SELECT payload->'moduleRecords'->'Contas financeiras' AS accounts,payload->'moduleRecords'->'Razão financeiro' AS ledger,payload->'moduleRecords'->'Conciliações' AS reconciliations FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1",[company]);
 if(!r||![r.accounts,r.ledger,r.reconciliations].every(x=>Array.isArray(x)&&x.length<=100000))return reply({error:"Fonte financeira indisponível ou acima do limite."},503);
 try{return reply({review:reconciliationReview(r.accounts,r.ledger,r.reconciliations,account,from,to,page),observedAt:new Date().toISOString()});}catch(e){return reply({error:e instanceof Error?e.message:"Consulta inválida."},400);}
}catch{return reply({error:"Auditoria indisponível."},503);}}
