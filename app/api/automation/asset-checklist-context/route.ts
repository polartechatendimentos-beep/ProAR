import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {primaryAutomationCompany} from "@/lib/automation-production";
import {liveChecklistContext} from "@/lib/automation-checklist-server";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!hasPermission(s,"equipamentos.visualizar")||!hasPermission(s,"os.visualizar")||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 const assetId=request.nextUrl.searchParams.get("assetId"),orderId=request.nextUrl.searchParams.get("orderId");
 if(!assetId||!orderId||assetId.length>200||orderId.length>200||assetId.trim()!==assetId||orderId.trim()!==orderId)return reply({error:"Informe referências válidas."},400);
 try{const {context}=await liveChecklistContext(company,assetId,orderId);return reply({context,observedAt:new Date().toISOString()});}catch{return reply({error:"Vínculo não confirmado ou fonte indisponível."},409);}
}catch{return reply({error:"Revisão de checklist indisponível."},503);}}
