import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {businessReview} from "@/lib/automation-business-review";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!hasPermission(s,"financeiro.visualizar")||!hasPermission(s,"os.visualizar")||!hasPermission(s,"equipamentos.visualizar")||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 const [r]=await automationSql().query("SELECT payload->'moduleRecords'->'Financeiro' AS titles,payload->'serviceOrders' AS orders,payload->'moduleRecords'->'Equipamentos' AS assets,(now() AT TIME ZONE 'America/Sao_Paulo')::date::text AS today FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1",[company]);
 if(!r||![r.titles,r.orders,r.assets].every(x=>Array.isArray(x)&&x.length<=10000))return reply({error:"Fonte financeira, operacional ou de equipamentos indisponível ou acima do limite."},503);
 return reply({review:businessReview(r.titles,r.orders,r.assets,String(r.today)),observedAt:new Date().toISOString()});
}catch{return reply({error:"Visão empresarial indisponível."},503);}}
