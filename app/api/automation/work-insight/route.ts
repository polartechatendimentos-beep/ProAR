import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {summarizeWorkMap,type WorkMapInput} from "@/lib/automation-work-insight";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 try{
  const session=sessionFromRequest(request),company=primaryAutomationCompany();
  if(!session||session.role!=="Administrador"||session.companyId!==company||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito à administração da empresa piloto."},403);
  const raw=request.nextUrl.searchParams.get("days")??"7";
  if(!["7","14","30"].includes(raw))return reply({error:"Período inválido."},400);
  const days=Number(raw),now=Date.now();
  // Only the saved maps belonging to the authenticated company, and only fields needed for counts.
  const rows=await automationSql().query(`
    SELECT w.payload->>'workId' AS "workId",left(coalesce(nullif(w.payload->>'workName',''),w.payload->>'workId'),160) AS name,
      w.payload->>'updatedAt' AS "updatedAt",
      jsonb_array_length(CASE WHEN jsonb_typeof(w.payload->'houses')='array' THEN w.payload->'houses' ELSE '[]'::jsonb END) AS "unitCount",
      COALESCE((SELECT jsonb_agg(jsonb_build_object('id',u->>'id','status',u->>'status','updatedAt',u->>'updatedAt'))
        FROM (SELECT value AS u FROM jsonb_array_elements(CASE WHEN jsonb_typeof(w.payload->'houses')='array' THEN w.payload->'houses' ELSE '[]'::jsonb END) LIMIT 2000) items),'[]'::jsonb) AS units
    FROM proar_state w
    WHERE w.payload->>'companyId'=$1
      AND w.payload->>'workId' ~ '^[a-zA-Z0-9_-]{1,100}$'
      AND w.id=CASE WHEN w.payload->>'workId'='reserva-imperial' THEN 'workmap-'||$1 ELSE 'workmap-'||$1||'-'||(w.payload->>'workId') END
      AND jsonb_typeof(w.payload->'houses')='array'
    ORDER BY w.id LIMIT 26
  `,[company]);
  return reply({success:true,days,checkedAt:new Date(now).toISOString(),truncated:rows.length>25,works:rows.slice(0,25).map(row=>summarizeWorkMap(row as WorkMapInput,now,days))});
 }catch{return reply({error:"Não foi possível consultar os mapas de obras."},503);}
}
