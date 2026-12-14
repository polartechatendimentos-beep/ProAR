import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {incidentHistory,incidentHistoryCsv} from "@/lib/incident-history";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
/** V80 — consulta somente leitura do histórico de ocorrências de todas as OS. */
export async function GET(request:NextRequest){try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!hasPermission(s,"os.visualizar")||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 const p=request.nextUrl.searchParams,status=p.get("status");
 const [r]=await automationSql().query("SELECT payload->'serviceOrders' AS orders FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1",[company]);
 if(!r||!Array.isArray(r.orders)||r.orders.length>50000)return reply({error:"Ordens de serviço indisponíveis."},503);
 const result=incidentHistory(r.orders,{status:status==="open"||status==="resolved"?status:"all",from:p.get("from")??undefined,to:p.get("to")??undefined,query:p.get("q")??undefined});
 if(p.get("format")==="csv")return new NextResponse("﻿"+incidentHistoryCsv(result.rows),{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":"attachment; filename=\"ocorrencias-proar.csv\"","Cache-Control":"private, no-store"}});
 return reply(result);
}catch{return reply({error:"Histórico de ocorrências indisponível."},503);}}
