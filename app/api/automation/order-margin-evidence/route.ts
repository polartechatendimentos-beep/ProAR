import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {orderMarginEvidence} from "@/lib/automation-order-margin-scenario";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!hasPermission(s,"financeiro.visualizar")||!hasPermission(s,"os.visualizar")||!hasPermission(s,"estoque.visualizar")||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 const orderId=request.nextUrl.searchParams.get("orderId");
 if(!orderId||orderId.length>200||orderId.trim()!==orderId)return reply({error:"Informe o ID da OS."},400);
 const [r]=await automationSql().query("SELECT payload->'serviceOrders' AS orders,payload->'moduleRecords'->'Produtos' AS products,coalesce(payload->'moduleRecords'->'Livro de estoque','[]'::jsonb) AS movements,payload->'moduleRecords'->'Financeiro' AS titles FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1",[company]);
 if(!r||![r.orders,r.products,r.movements,r.titles].every(Array.isArray)||r.orders.length>10000||r.products.length>10000||r.movements.length>50000||r.titles.length>10000)return reply({error:"Fonte indisponível ou acima do limite."},503);
 if(r.orders.filter((o:{id?:unknown})=>o?.id===orderId).length!==1)return reply({error:"OS inexistente ou duplicada."},409);
 return reply({evidence:orderMarginEvidence(r.orders,r.products,r.movements,r.titles,orderId),observedAt:new Date().toISOString()});
}catch{return reply({error:"Conferência de margem indisponível."},503);}}
