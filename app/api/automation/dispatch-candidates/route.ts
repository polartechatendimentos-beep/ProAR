import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {dispatchCandidates} from "@/lib/automation-dispatch-candidates";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!hasPermission(s,"os.visualizar")||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 const id=request.nextUrl.searchParams.get("orderId");
 if(!id||id.length>200||id.trim()!==id)return reply({error:"Informe a referência da OS."},400);
 const [r]=await automationSql().query("SELECT payload->'serviceOrders' AS orders,(SELECT coalesce(jsonb_agg(jsonb_build_object('id',e->'id','name',e->'name','status',e->'status','serviceCompetencies',e->'serviceCompetencies','workdayStart',e->'workdayStart','workdayEnd',e->'workdayEnd')),'[]'::jsonb) FROM jsonb_array_elements(CASE WHEN jsonb_typeof(payload->'moduleRecords'->'Funcionários')='array' THEN payload->'moduleRecords'->'Funcionários' ELSE '[]'::jsonb END) e) AS employees,jsonb_typeof(payload->'moduleRecords'->'Funcionários') AS employees_type,(now() AT TIME ZONE 'America/Sao_Paulo')::date::text AS today FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1",[company]);
 if(!r||r.employees_type!=="array"||![r.orders,r.employees].every(x=>Array.isArray(x)&&x.length<=10000))return reply({error:"Fonte de agenda ou equipe indisponível."},503);
 try{return reply({dispatch:dispatchCandidates(r.orders,r.employees,id,String(r.today)),observedAt:new Date().toISOString()});}catch(e){return reply({error:e instanceof Error?e.message:"Consulta não confirmada."},409);}
}catch{return reply({error:"Sugestões indisponíveis."},503);}}
