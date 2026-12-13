import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {mobileStockInventory} from "@/lib/automation-mobile-stock";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!hasPermission(s,"estoque.visualizar")||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 const q=request.nextUrl.searchParams.get("q")??"",page=Number(request.nextUrl.searchParams.get("page")??"1");
 if(q.length>150||!Number.isInteger(page)||page<1||page>4000)return reply({error:"Filtro inválido."},400);
 const [r]=await automationSql().query("SELECT payload->'moduleRecords'->'Produtos' AS products,payload->'moduleRecords'->'Livro de estoque' AS movements FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1",[company]);
 if(!r||!Array.isArray(r.products)||!Array.isArray(r.movements)||r.products.length>10000||r.movements.length>100000)return reply({error:"Livro de estoque indisponível ou acima do limite."},503);
 return reply({inventory:mobileStockInventory(r.products,r.movements,q,page),observedAt:new Date().toISOString()});
}catch{return reply({error:"Estoque móvel indisponível."},503);}}
