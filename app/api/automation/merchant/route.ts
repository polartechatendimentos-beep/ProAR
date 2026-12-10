import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {primaryAutomationCompany} from "@/lib/automation-production";
import {merchantConfigured,fetchMerchantReceipts} from "@/lib/automation-merchant-receipts";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=25;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:NextRequest){try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.companyId!==company||s.role!=="Administrador"||!hasPermission(s,"financeiro.visualizar")||!hasPermission(s,"financeiro.conciliar")||request.headers.get("origin")!==request.nextUrl.origin||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 if(!merchantConfigured())return reply({error:"Recebimentos Mercado Pago não configurados para esta empresa."},503);
 return reply(await fetchMerchantReceipts());
 }catch{return reply({error:"Consulta não confirmada. Confira as credenciais e a conta recebedora."},503);}}
