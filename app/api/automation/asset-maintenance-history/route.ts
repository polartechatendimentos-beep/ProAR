import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {assetMeasurementHistory} from "@/lib/automation-asset-measurement-history";
import {assetMaintenanceHistory} from "@/lib/automation-asset-maintenance-history";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!hasPermission(s,"equipamentos.visualizar")||!hasPermission(s,"os.visualizar")||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 const id=request.nextUrl.searchParams.get("assetId"),page=Number(request.nextUrl.searchParams.get("page")??"1");
 if(!id||id.length>200||id.trim()!==id||!Number.isInteger(page)||page<1||page>200)return reply({error:"Referência inválida."},400);
 const [r]=await automationSql().query("SELECT payload->'moduleRecords'->'Equipamentos' AS assets,payload->'serviceOrders' AS orders FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1",[company]);
 if(!r||![r.assets,r.orders].every(x=>Array.isArray(x)&&x.length<=10000))return reply({error:"Fonte de ativos ou OS indisponível."},503);
 const observedAt=new Date().toISOString();try{return reply({history:assetMaintenanceHistory(r.assets,r.orders,id,observedAt,page),measurements:assetMeasurementHistory(r.assets,r.orders,id,observedAt),observedAt});}catch(e){return reply({error:e instanceof Error?e.message:"Histórico não confirmado."},409);}
}catch{return reply({error:"Histórico indisponível."},503);}}
