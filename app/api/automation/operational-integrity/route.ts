import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {auditOperationalReferences} from "@/lib/audit-operational-references";
import {rootDomain} from "@/lib/tenant-host";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany(),slug=(process.env.PROAR_PRIMARY_COMPANY_SLUG||"polartech").trim().toLowerCase();
 if(!s||s.role!=="Administrador"||s.companyId!==company||s.companySlug!==slug||request.nextUrl.hostname!==slug+"."+rootDomain()||!hasPermission(s,"auditoria.visualizar")||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 if(request.nextUrl.search)return reply({error:"Consulta sem parâmetros."},400);
 const [row]=await automationSql().query(`SELECT payload->'serviceOrders' AS orders,payload->'moduleRecords'->'Financeiro' AS finance,payload->'moduleRecords'->'Produtos' AS products,payload->'moduleRecords'->'Livro de estoque' AS "stockBook",payload->'moduleRecords'->'Razão financeiro' AS "financialLedger" FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1`,[company]);
 if(!row)return reply({error:"Fonte operacional indisponível."},503);
 return reply({report:auditOperationalReferences({orders:row.orders,finance:row.finance,products:row.products,stockBook:row.stockBook,financialLedger:row.financialLedger}),observedAt:new Date().toISOString()});
}catch{return reply({error:"Auditoria de integridade indisponível."},503);}}
