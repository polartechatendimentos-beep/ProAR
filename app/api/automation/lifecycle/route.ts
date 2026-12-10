import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {parseFeedback,billingReviewDraft} from "@/lib/automation-lifecycle-v22";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function access(request:NextRequest){
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!(await validateCompanyAccess(company)).ok)return null;
 return {company,actor:s.username};
}
export async function GET(request:NextRequest){
 try{
 const a=await access(request);if(!a)return reply({error:"Acesso restrito."},403);
 const sql=automationSql();
 const [rows,summary]=await Promise.all([
 sql.query('SELECT c.kind,c.source_id AS "sourceId",CASE WHEN c.eligible THEN c.customer_id ELSE NULL END AS "customerId",c.eligible,c.reason,c.due_date::text AS "dueDate",c.balance::float8 AS balance,c.score,coalesce(f.revision,0) AS "followupRevision",f.decision AS "followupDecision",f.review_on::text AS "reviewOn",coalesce(f.contact_paused,false) AS "contactPaused" FROM proar_lifecycle_candidates($1) c LEFT JOIN proar_lifecycle_followup_view($1) f ON f.kind=c.kind AND f.source_id=c.source_id ORDER BY c.eligible DESC,c.kind,c.due_date NULLS LAST,c.source_id LIMIT 200',[a.company]),
 sql.query("SELECT kind,reason,count(*)::int AS total,avg(score)::float8 AS average FROM proar_lifecycle_candidates($1) GROUP BY kind,reason",[a.company])
 ]);
 return reply({rows,summary,checkedAt:new Date().toISOString(),limit:200});
 }catch{return reply({error:"Central de relacionamento indisponível."},503);}
}
export async function POST(request:NextRequest){
 try{
 const a=await access(request);if(!a||request.headers.get("origin")!==request.nextUrl.origin||request.headers.get("sec-fetch-site")!=="same-origin")return reply({error:"Acesso não autorizado."},403);
 const raw=await request.text();if(raw.length>4000)return reply({error:"Requisição grande demais."},413);
 let body;try{body=JSON.parse(raw);}catch{return reply({error:"Requisição inválida."},400);}
 const sql=automationSql();
 if(body?.operation==="billing_draft"){
  if(Object.keys(body).some(k=>!["operation","sourceId","customerId","confirmed"].includes(k))||typeof body.sourceId!=="string"||body.sourceId.length>200||typeof body.customerId!=="string"||body.customerId.length>200||body.confirmed!==true)return reply({error:"Confirme a conferência humana."},400);
  const [r]=await sql.query("SELECT c.source_id,c.due_date::text AS due_date,c.balance::float8 AS balance FROM proar_lifecycle_candidates($1) c LEFT JOIN proar_lifecycle_followup_view($1) f ON f.kind=c.kind AND f.source_id=c.source_id WHERE c.kind='billing' AND c.eligible AND c.source_id=$2 AND c.customer_id=$3 AND NOT coalesce(f.contact_paused,false)",[a.company,body.sourceId,body.customerId]);
  if(!r)return reply({error:"O título não está mais elegível. Atualize a consulta."},409);
  return reply({draft:billingReviewDraft(String(r.source_id),String(r.due_date),Number(r.balance)),checkedAt:new Date().toISOString(),sent:false});
 }
 let f;try{f=parseFeedback(body);}catch(e){return reply({error:e instanceof Error?e.message:"Registro inválido."},400);}
 const [r]=await sql.query("SELECT proar_lifecycle_record_feedback($1,$2,$3,$4::uuid,$5,$6,$7) AS result",[a.company,f.orderId,f.customerId,f.requestId,f.score,f.channel,a.actor]);
 return r?.result==="saved"||r?.result==="replay"?reply({saved:true,replay:r.result==="replay"}):reply({error:"Vínculo alterado, OS não elegível ou resposta já registrada. Atualize a consulta."},409);
 }catch{return reply({error:"Operação indisponível. Confira o registro antes de repetir."},503);}
}
