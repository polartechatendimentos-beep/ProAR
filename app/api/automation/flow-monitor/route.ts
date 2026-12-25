import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {parseFlowMonitorRows} from "@/lib/automation-flow-monitor";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso administrativo necessário."},403);
 const raw=request.nextUrl.searchParams.get("days")??"7";if(raw!=="7"&&raw!=="30")return reply({error:"Período inválido."},400);
 const days=Number(raw),sql=automationSql();
 const rows=await sql.query(`WITH scoped AS (
  SELECT id,flow_id,status::text AS status,created_at,due_at FROM proar_automation_runs WHERE company_id=$1 AND mode='live' AND created_at>=now()-($2::int*interval '1 day')
 ), stats AS (
  SELECT flow_id,count(*)::int AS total,count(*) FILTER(WHERE status='completed')::int AS completed,
   count(*) FILTER(WHERE status='pending_task')::int AS pending,count(*) FILTER(WHERE status='awaiting_approval')::int AS approval,
   count(*) FILTER(WHERE status='ignored')::int AS ignored,count(*) FILTER(WHERE status='rejected')::int AS rejected,
   count(*) FILTER(WHERE status IN ('failed','error'))::int AS failed,
   count(*) FILTER(WHERE status IS NULL OR status NOT IN ('completed','pending_task','awaiting_approval','ignored','rejected','failed','error'))::int AS other,
   count(*) FILTER(WHERE status IN ('pending_task','awaiting_approval') AND due_at<now())::int AS overdue
  FROM scoped GROUP BY flow_id
 ), latest AS (SELECT DISTINCT ON(flow_id) flow_id,created_at,status FROM scoped ORDER BY flow_id,created_at DESC,id DESC)
 SELECT f.id::text AS id,f.definition->>'name' AS name,f.enabled,coalesce(a.total,0)::int AS total,coalesce(a.completed,0)::int AS completed,coalesce(a.pending,0)::int AS pending,coalesce(a.approval,0)::int AS approval,coalesce(a.ignored,0)::int AS ignored,coalesce(a.rejected,0)::int AS rejected,coalesce(a.failed,0)::int AS failed,coalesce(a.other,0)::int AS other,coalesce(a.overdue,0)::int AS overdue,b.created_at AS "lastAt",b.status AS "lastStatus"
 FROM proar_automation_flows f LEFT JOIN stats a ON a.flow_id=f.id LEFT JOIN latest b ON b.flow_id=f.id WHERE f.company_id=$1 ORDER BY f.enabled DESC,f.id LIMIT 501`,[company,days]);
 const result=parseFlowMonitorRows(rows.map(row=>({...row,lastAt:row.lastAt instanceof Date?row.lastAt.toISOString():row.lastAt})));
 if(!result)return reply({error:"Registros incompletos ou inconsistentes. Nenhum total foi apresentado."},503);
 return reply({companyId:company,days,observedAt:new Date().toISOString(),rows:result});
 }catch{return reply({error:"Monitoramento por fluxo indisponível."},503);}
}
