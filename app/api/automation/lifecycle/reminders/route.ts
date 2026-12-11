import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {reminderBands} from "@/lib/automation-lifecycle-reminders";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 // Canonical source and latest revision are read in a single snapshot, not a cached contact list.
 const query=`WITH current_review AS (
 SELECT f.kind,f.source_id,f.revision,f.review_on,f.updated_at,
 CASE WHEN c.eligible IS DISTINCT FROM true OR c.customer_id IS DISTINCT FROM f.customer_id THEN
   CASE WHEN c.reason='recorded' AND c.customer_id=f.customer_id THEN 'reviewed' ELSE 'inconsistent' END
 WHEN f.decision='blocked' THEN 'blocked'
 WHEN f.decision='reviewed' THEN 'reviewed'
 WHEN f.decision='deferred' THEN CASE WHEN f.review_on IS NULL THEN 'inconsistent' WHEN f.review_on<(now() AT TIME ZONE 'America/Sao_Paulo')::date THEN 'overdue' WHEN f.review_on=(now() AT TIME ZONE 'America/Sao_Paulo')::date THEN 'today' ELSE 'upcoming' END
 ELSE NULL END AS band
 FROM proar_lifecycle_followup_view($1) f LEFT JOIN proar_lifecycle_candidates($1) c ON c.kind=f.kind AND c.source_id=f.source_id
 ), summary AS (SELECT band,count(*)::int AS total FROM current_review WHERE band IS NOT NULL GROUP BY band),
 visible AS (SELECT kind,source_id AS "sourceId",revision,review_on::text AS "reviewOn",updated_at AS "updatedAt",band FROM current_review WHERE band IS NOT NULL AND ($2='all' OR band=$2) ORDER BY CASE band WHEN 'overdue' THEN 0 WHEN 'today' THEN 1 WHEN 'inconsistent' THEN 2 WHEN 'upcoming' THEN 3 WHEN 'blocked' THEN 4 ELSE 5 END,review_on NULLS LAST,kind,source_id LIMIT 100)
 SELECT coalesce((SELECT jsonb_object_agg(band,total) FROM summary),'{}'::jsonb) AS summary,coalesce((SELECT jsonb_agg(to_jsonb(v)) FROM visible v),'[]'::jsonb) AS rows`;
 const band=request.nextUrl.searchParams.get("band")||"all";
 if(band!=="all"&&!reminderBands.some(v=>v===band))return reply({error:"Filtro inválido."},400);
 const [data]=await automationSql().query(query,[company,band]);
 return reply({summary:data?.summary??{},rows:data?.rows??[],observedAt:new Date().toISOString(),limit:100});
 }catch{return reply({error:"Lembretes indisponíveis."},503);}
}
