import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {readCampaignState} from "@/lib/chatdesk-campaign-store";
import {operationalPriorities,campaignPriorityCounts,type Counts,type OperationalGroup} from "@/lib/automation-operational-priorities";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const count=(n:unknown)=>{if((typeof n!=="string"&&typeof n!=="number")||!Number.isSafeInteger(Number(n))||Number(n)<0)throw Error("Indicador inconsistente.");return Number(n);};
export async function GET(request:NextRequest){
 try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 const observedAt=new Date(),sql=automationSql();
 const operations=async():Promise<Counts>=>{
  const rows=await sql.query("SELECT code,total::text AS total FROM proar_health_signals($1) WHERE code IN ('outbound_uncertain','rpa_expired_lease','overdue_tasks','delayed_processes')",[company]);
  const keys=["outbound_uncertain","rpa_expired_lease","overdue_tasks","delayed_processes"] as const;
  return Object.fromEntries(keys.map(k=>{const row=rows.filter(x=>x.code===k);if(row.length!==1)throw Error("Indicador indisponível.");return [k,count(row[0].total)];}));
 };
 const relationship=async():Promise<Counts>=>{
  const [r]=await sql.query(`WITH candidates AS (SELECT * FROM proar_lifecycle_candidates($1)), latest AS (SELECT * FROM proar_lifecycle_followup_view($1))
 SELECT (SELECT count(*) FROM latest f JOIN candidates c ON c.kind=f.kind AND c.source_id=f.source_id AND c.customer_id=f.customer_id WHERE c.eligible AND f.decision='deferred' AND f.review_on<=(now() AT TIME ZONE 'America/Sao_Paulo')::date)::text AS review_due,
 (SELECT count(*) FROM candidates WHERE reason NOT IN ('review','recorded'))::text AS unlinked,
 (SELECT count(*) FROM candidates c JOIN proar_lifecycle_feedback f ON f.company_id=$1 AND f.order_id=c.source_id AND f.customer_id=c.customer_id WHERE c.kind='feedback' AND c.reason='recorded' AND c.score BETWEEN 1 AND 2 AND f.created_at BETWEEN now()-interval '90 days' AND now())::text AS low_feedback`,[company]);
  return {review_due:count(r?.review_due),unlinked:count(r?.unlinked),low_feedback:count(r?.low_feedback)};
 };
 const campaigns=async():Promise<Counts>=>{const {state}=await readCampaignState(company);return campaignPriorityCounts(state.campaigns,observedAt.getTime());};
 const sources:OperationalGroup[]=["operations","relationship","campaigns"];
 const results=await Promise.allSettled([operations(),relationship(),campaigns()]);
 const counts:Counts={},available:OperationalGroup[]=[];
 for(let i=0;i<results.length;i++){const result=results[i];if(result.status==="fulfilled"){Object.assign(counts,result.value);available.push(sources[i]);}}
 return reply({counts,available,priorities:operationalPriorities(counts,available),observedAt:observedAt.toISOString(),complete:available.length===sources.length});
 }catch{return reply({error:"Resumo operacional indisponível."},503);}
}
