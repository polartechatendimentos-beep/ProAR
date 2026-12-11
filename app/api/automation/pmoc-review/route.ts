import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {agendaToday} from "@/lib/agenda-calendar";
import {pmocAutomationReview,pmocBands} from "@/lib/automation-pmoc-review";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 const band=request.nextUrl.searchParams.get("band")||"all";
 if(band!=="all"&&!pmocBands.some(b=>b===band))return reply({error:"Filtro inválido."},400);
 const [row]=await automationSql().query("SELECT jsonb_build_object('moduleRecords',jsonb_build_object('PMOC',coalesce(payload->'moduleRecords'->'PMOC','[]'::jsonb)),'serviceOrders',coalesce(payload->'serviceOrders','[]'::jsonb),'customers',coalesce(payload->'customers','[]'::jsonb)) AS payload FROM proar_state WHERE id=$1 AND coalesce(payload->>'_companyId',$1)=$1",[company]);
 if(!row)return reply({error:"Base operacional indisponível."},503);
 const today=agendaToday(),report=pmocAutomationReview(row.payload,today);
 return reply({totals:report.totals,invalidRows:report.invalidRows,rows:report.rows.filter(r=>band==="all"||r.band===band).slice(0,100),today,checkedAt:new Date().toISOString(),limit:100});
 }catch{return reply({error:"Consulta preventiva indisponível."},503);}
}
