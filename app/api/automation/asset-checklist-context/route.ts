import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {assetChecklistContext} from "@/lib/automation-asset-checklist";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!hasPermission(s,"equipamentos.visualizar")||!hasPermission(s,"os.visualizar")||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 const assetId=request.nextUrl.searchParams.get("assetId"),orderId=request.nextUrl.searchParams.get("orderId");
 if(!assetId||!orderId||assetId.length>200||orderId.length>200||assetId.trim()!==assetId||orderId.trim()!==orderId)return reply({error:"Informe referências válidas."},400);
 const [r]=await automationSql().query("SELECT payload->'moduleRecords'->'Equipamentos' AS assets,payload->'serviceOrders' AS orders FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1",[company]);
 if(!r||![r.assets,r.orders].every(x=>Array.isArray(x)&&x.length<=10000))return reply({error:"Fonte indisponível ou acima do limite."},503);
 try{return reply({context:assetChecklistContext(r.assets,r.orders,assetId,orderId),observedAt:new Date().toISOString()});}catch(e){return reply({error:e instanceof Error?e.message:"Vínculo não confirmado."},409);}
}catch{return reply({error:"Revisão de checklist indisponível."},503);}}
