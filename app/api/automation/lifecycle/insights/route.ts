import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {reviewWindows,parseCommunicationReview,communicationReviewDraft} from "@/lib/automation-relationship-insights";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function access(request:NextRequest){
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 return s&&s.role==="Administrador"&&s.companyId===company&&(await validateCompanyAccess(company)).ok?company:null;
}
export async function GET(request:NextRequest){
 try{
 const company=await access(request);if(!company)return reply({error:"Acesso restrito."},403);
 const days=Number(request.nextUrl.searchParams.get("days")||"90");
 if(!reviewWindows.some(n=>n===days))return reply({error:"Período inválido."},400);
 const sql=automationSql();
 const query=`WITH current_feedback AS (
 SELECT c.source_id,c.customer_id,c.reason,c.score,c.eligible, f.created_at,f.channel,
 coalesce(v.contact_paused,false) AS paused
 FROM proar_lifecycle_candidates($1) c
 LEFT JOIN proar_lifecycle_feedback f ON f.company_id=$1 AND f.order_id=c.source_id AND f.customer_id=c.customer_id
 LEFT JOIN proar_lifecycle_followup_view($1) v ON v.kind=c.kind AND v.source_id=c.source_id
 WHERE c.kind='feedback'
 ), samples AS (
 SELECT * FROM current_feedback WHERE reason='recorded' AND score BETWEEN 1 AND 5
 AND created_at>=now()-($2::int * interval '1 day') AND created_at<=now()
 ), summary AS (
 SELECT count(*)::int AS responses,avg(score)::float8 AS average,
 count(*) FILTER(WHERE score<=2)::int AS low,count(*) FILTER(WHERE score>=4)::int AS high,
 count(*) FILTER(WHERE score=3)::int AS neutral FROM samples
 ), by_score AS (SELECT score,count(*)::int AS total FROM samples GROUP BY score),
 by_channel AS (SELECT channel,count(*)::int AS total FROM samples GROUP BY channel),
 current_totals AS (SELECT count(*)::int AS orders,count(*) FILTER(WHERE eligible AND NOT paused)::int AS pending,count(*) FILTER(WHERE eligible AND paused)::int AS paused,count(*) FILTER(WHERE reason NOT IN ('recorded','review'))::int AS blocked,count(*) FILTER(WHERE reason='recorded')::int AS recorded FROM current_feedback),
 visible AS (
 SELECT source_id AS "sourceId",customer_id AS "customerId",'recovery'::text AS purpose,score,created_at AS "recordedAt",paused FROM samples WHERE score<=2
 UNION ALL SELECT source_id,customer_id,'feedback',NULL::smallint,NULL::timestamptz,false FROM current_feedback WHERE eligible AND NOT paused
 ), limited AS (SELECT * FROM visible ORDER BY CASE purpose WHEN 'recovery' THEN 0 ELSE 1 END,score NULLS LAST,"recordedAt" DESC NULLS LAST,"sourceId" LIMIT 100)
 SELECT to_jsonb(s) AS summary,to_jsonb(t) AS current,coalesce((SELECT jsonb_agg(to_jsonb(b) ORDER BY b.score) FROM by_score b),'[]'::jsonb) AS distribution,coalesce((SELECT jsonb_agg(to_jsonb(b) ORDER BY b.channel) FROM by_channel b),'[]'::jsonb) AS channels,coalesce((SELECT jsonb_agg(to_jsonb(l) ORDER BY CASE l.purpose WHEN 'recovery' THEN 0 ELSE 1 END,l.score NULLS LAST,l."recordedAt" DESC NULLS LAST,l."sourceId") FROM limited l),'[]'::jsonb) AS rows FROM summary s CROSS JOIN current_totals t`;
 const [r]=await sql.query(query,[company,days]);
 return reply({...r,days,checkedAt:new Date().toISOString(),limit:100});
 }catch{return reply({error:"Indicadores de relacionamento indisponíveis."},503);}
}
export async function POST(request:NextRequest){
 try{
 const company=await access(request);if(!company||request.headers.get("origin")!==request.nextUrl.origin||request.headers.get("sec-fetch-site")!=="same-origin")return reply({error:"Acesso não autorizado."},403);
 const raw=await request.text();if(raw.length>4000)return reply({error:"Requisição grande demais."},413);
 let f;try{f=parseCommunicationReview(JSON.parse(raw));}catch(e){return reply({error:e instanceof Error?e.message:"Solicitação inválida."},400);}
 const [r]=await automationSql().query("SELECT c.source_id FROM proar_lifecycle_candidates($1) c LEFT JOIN proar_lifecycle_followup_view($1) v ON v.kind=c.kind AND v.source_id=c.source_id JOIN proar_state s ON s.id=$1 AND coalesce(s.payload->>'_companyId',$1)=$1 WHERE c.kind='feedback' AND c.source_id=$2 AND c.customer_id=$4 AND NOT coalesce(v.contact_paused,false) AND (($3='feedback' AND c.eligible) OR ($3='recovery' AND c.reason='recorded' AND c.score BETWEEN 1 AND 2))",[company,f.sourceId,f.purpose,f.customerId]);
 if(!r)return reply({error:"A OS não está mais disponível para esta revisão. Atualize a central."},409);
 return reply({...communicationReviewDraft(f.purpose,f.channel),sent:false,checkedAt:new Date().toISOString()});
 }catch{return reply({error:"Não foi possível preparar a prévia."},503);}
}
