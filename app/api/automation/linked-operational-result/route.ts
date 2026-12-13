import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {financeDay} from "@/lib/automation-finance-overview";
import {linkedOperationalResult,type LinkedTitle,type LinkedOrder,type LinkedContract} from "@/lib/automation-linked-operational-result";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!hasPermission(s,"financeiro.visualizar")||!hasPermission(s,"os.visualizar")||!hasPermission(s,"licitacoes.visualizar")||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 const from=request.nextUrl.searchParams.get("from"),to=request.nextUrl.searchParams.get("to");
 if(!financeDay(from)||!financeDay(to)||from>to||Date.parse(to)-Date.parse(from)>365*86400000)return reply({error:"Informe um período de até 366 dias."},400);
 const [r]=await automationSql().query("SELECT payload->'moduleRecords'->'Financeiro' AS titles,payload->'serviceOrders' AS orders,coalesce(payload->'moduleRecords'->'Certames','[]'::jsonb) AS contracts FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1",[company]);
 if(!r||![r.titles,r.orders,r.contracts].every(v=>Array.isArray(v)&&v.length<=10000))return reply({error:"Fonte indisponível ou acima do limite."},503);
 return reply({result:linkedOperationalResult(r.titles as LinkedTitle[],r.orders as LinkedOrder[],r.contracts as LinkedContract[],from,to),observedAt:new Date().toISOString()});
}catch{return reply({error:"Resultado operacional indisponível."},503);}}
