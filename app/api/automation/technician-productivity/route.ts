import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {financeDay} from "@/lib/automation-finance-overview";
import {technicianProductivity,type ProductivityOrder} from "@/lib/automation-technician-productivity";
import type {LaborEmployee} from "@/lib/automation-field-cost-scenario";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!hasPermission(s,"financeiro.visualizar")||!hasPermission(s,"os.visualizar")||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 const from=request.nextUrl.searchParams.get("from"),to=request.nextUrl.searchParams.get("to");
 if(!financeDay(from)||!financeDay(to)||from>to||Date.parse(to)-Date.parse(from)>365*86400000)return reply({error:"Informe período válido de até 366 dias."},400);
 const [r]=await automationSql().query("SELECT (SELECT coalesce(jsonb_agg(jsonb_build_object('id',o->'id','status',o->'status','employeeId',o->'employeeId','techId',o->'techId','date',o->'date','checkInAt',o->'checkInAt','checkOutAt',o->'checkOutAt')),'[]'::jsonb) FROM jsonb_array_elements(CASE WHEN jsonb_typeof(payload->'serviceOrders')='array' THEN payload->'serviceOrders' ELSE '[]'::jsonb END) o) AS orders,(SELECT coalesce(jsonb_agg(jsonb_build_object('id',e->'id','name',e->'name')),'[]'::jsonb) FROM jsonb_array_elements(CASE WHEN jsonb_typeof(payload->'moduleRecords'->'Funcionários')='array' THEN payload->'moduleRecords'->'Funcionários' ELSE '[]'::jsonb END) e) AS employees,jsonb_typeof(payload->'serviceOrders') AS orders_type,jsonb_typeof(payload->'moduleRecords'->'Funcionários') AS employees_type,(now() AT TIME ZONE 'America/Sao_Paulo')::date::text AS today,now() AS observed_at FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1",[company]);
 if(!r||r.orders_type!=="array"||r.employees_type!=="array"||!Array.isArray(r.orders)||!Array.isArray(r.employees)||r.orders.length>10000||r.employees.length>10000)return reply({error:"Fonte de OS ou funcionários indisponível ou acima do limite."},503);
 if(to>String(r.today))return reply({error:"O período não pode terminar no futuro."},400);
 const observedAt=new Date(r.observed_at).toISOString();
 return reply({productivity:technicianProductivity(r.orders as ProductivityOrder[],r.employees as LaborEmployee[],from,to,observedAt),observedAt});
}catch{return reply({error:"Indicadores operacionais indisponíveis."},503);}}
