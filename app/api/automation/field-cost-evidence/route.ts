import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {laborEvidence,type LaborOrder,type LaborEmployee} from "@/lib/automation-field-cost-scenario";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!hasPermission(s,"financeiro.visualizar")||!hasPermission(s,"os.visualizar")||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 const orderId=request.nextUrl.searchParams.get("orderId");
 if(!orderId||orderId.length>200||orderId.trim()!==orderId)return reply({error:"Informe o ID da OS."},400);
 const [r]=await automationSql().query("SELECT payload->'serviceOrders' AS orders,(SELECT coalesce(jsonb_agg(jsonb_build_object('id',e->'id','name',e->'name')),'[]'::jsonb) FROM jsonb_array_elements(CASE WHEN jsonb_typeof(payload->'moduleRecords'->'Funcionários')='array' THEN payload->'moduleRecords'->'Funcionários' ELSE '[]'::jsonb END) e) AS employees FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1",[company]);
 if(!r||!Array.isArray(r.orders)||r.orders.length>10000||!Array.isArray(r.employees)||r.employees.length>10000)return reply({error:"Fonte indisponível ou acima do limite."},503);
 if(r.orders.filter((o:LaborOrder)=>o?.id===orderId).length!==1)return reply({error:"OS inexistente ou duplicada."},409);
 const observedAt=new Date().toISOString();
 return reply({evidence:laborEvidence(r.orders as LaborOrder[],r.employees as LaborEmployee[],orderId,observedAt),observedAt});
}catch{return reply({error:"Conferência de duração indisponível."},503);}}
