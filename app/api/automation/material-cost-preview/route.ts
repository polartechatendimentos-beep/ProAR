import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {materialCostPreview,type CostOrder,type CostProduct,type StockMovement} from "@/lib/automation-material-cost-preview";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!hasPermission(s,"financeiro.visualizar")||!hasPermission(s,"os.visualizar")||!hasPermission(s,"estoque.visualizar")||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 const orderId=request.nextUrl.searchParams.get("orderId");
 if(!orderId||orderId.length>200||orderId.trim()!==orderId)return reply({error:"Informe o ID da OS."},400);
 const [r]=await automationSql().query("SELECT payload->'serviceOrders' AS orders,payload->'moduleRecords'->'Produtos' AS products,coalesce(payload->'moduleRecords'->'Livro de estoque','[]'::jsonb) AS movements FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1",[company]);
 if(!r||!Array.isArray(r.orders)||r.orders.length>10000||!Array.isArray(r.products)||r.products.length>10000||!Array.isArray(r.movements)||r.movements.length>50000)return reply({error:"Fonte indisponível ou acima do limite."},503);
 if(r.orders.filter((o:CostOrder)=>o?.id===orderId).length!==1)return reply({error:"OS inexistente ou duplicada."},409);
 return reply({result:materialCostPreview(r.orders as CostOrder[],r.products as CostProduct[],r.movements as StockMovement[],orderId),observedAt:new Date().toISOString()});
}catch{return reply({error:"Estimativa de materiais indisponível."},503);}}
