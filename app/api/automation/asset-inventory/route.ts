import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {assetInventory,assetFilters,type AssetFilter} from "@/lib/automation-asset-inventory";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!hasPermission(s,"equipamentos.visualizar")||!hasPermission(s,"os.visualizar")||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 const filter=request.nextUrl.searchParams.get("filter")??"all",search=request.nextUrl.searchParams.get("q")??"",page=Number(request.nextUrl.searchParams.get("page")??"1");
 if(!assetFilters.includes(filter as AssetFilter)||search.length>150||!Number.isInteger(page)||page<1||page>200)return reply({error:"Filtros inválidos."},400);
 const [r]=await automationSql().query("SELECT payload->'moduleRecords'->'Equipamentos' AS assets,payload->'serviceOrders' AS orders,(now() AT TIME ZONE 'America/Sao_Paulo')::date::text AS today FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1",[company]);
 if(!r||![r.assets,r.orders].every(x=>Array.isArray(x)&&x.length<=10000))return reply({error:"Fonte de ativos ou OS indisponível ou acima do limite."},503);
 return reply({inventory:assetInventory(r.assets,r.orders,String(r.today),filter as AssetFilter,search,page),observedAt:new Date().toISOString()});
}catch{return reply({error:"Inventário indisponível."},503);}}
