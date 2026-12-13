import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {workforceReview,routeSequence} from "@/lib/automation-workforce-planning";
import {assetCareReview,portalReadiness} from "@/lib/automation-asset-care-review";
import {businessReview} from "@/lib/automation-business-review";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!hasPermission(s,"os.visualizar")||!hasPermission(s,"equipamentos.visualizar")||!hasPermission(s,"configuracoes.visualizar")||!hasPermission(s,"financeiro.visualizar")||!hasPermission(s,"licitacoes.visualizar")||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito à visão administrativa integrada."},403);
 const p=request.nextUrl.searchParams,day=p.get("day")??"",employeeId=p.get("employeeId")??"";
 const [r]=await automationSql().query("SELECT payload->'moduleRecords'->'Financeiro' AS titles,payload->'serviceOrders' AS orders,payload->'moduleRecords'->'Equipamentos' AS assets,payload->'moduleRecords'->'Funcionários' AS staff,payload->'moduleRecords'->'Documentação / Habilitação' AS documents,(now() AT TIME ZONE 'America/Sao_Paulo')::date::text AS today,now() AS observed_at FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1",[company]);
 if(!r||![r.titles,r.orders,r.assets,r.staff,r.documents].every(x=>Array.isArray(x)&&x.length<=10000))return reply({error:"Uma das fontes administrativas está ausente ou acima do limite. Confira os cadastros."},503);
 const today=String(r.today),observedAt=new Date(r.observed_at).toISOString();
 try{
 const workforce=workforceReview(r.staff,r.orders,day||today,today);
 const route=employeeId?routeSequence(r.staff,r.orders,employeeId,day||today):null;
 const care=assetCareReview(r.assets,r.orders,r.documents,today,observedAt);
 const portal=portalReadiness(r.orders),business=businessReview(r.titles,r.orders,r.assets,today);
 return reply({workforce,route,care,portal,business,observedAt,persisted:false});
 }catch(e){return reply({error:e instanceof Error?e.message:"Consulta inválida."},400);}
}catch{return reply({error:"Inteligência operacional indisponível."},503);}}
