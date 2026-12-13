import {randomUUID} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import {GET as getState} from "../../../state/route";
import {chatAccess,readChat} from "@/lib/chatdesk-store";
import {hasPermission} from "@/lib/permissions";
import {readAuthBody,AuthRequestError} from "@/lib/auth-request-security";
import {readProspectState} from "@/lib/chatdesk-prospect-store";
import {prospectVisitContext,checkProspectVisit,type VisitInput} from "@/lib/chatdesk-prospect-visit";
import type {ActionState} from "@/lib/chatdesk-actions";
export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:NextRequest){
 if(request.headers.get("sec-fetch-site")!=="same-origin"||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Origem inválida."},403);
 const access=chatAccess(request);
 if(!access?.actor.admin||!(["clientes.visualizar","os.visualizar","os.editar"] as const).every(p=>hasPermission(access.session,p)))return reply({error:"Acesso administrativo à agenda necessário."},403);
 try{
  const x=await readAuthBody(request);
  if(typeof x.planId!=="string"||typeof x.leadId!=="string"||x.planId.length>36||x.leadId.length>80||!["context","check"].includes(String(x.action)))return reply({error:"Solicitação inválida."},400);
  const {state}=await readProspectState(access.companyId);
  const result=await getState(request),body=await result.json();
  const slug=String(process.env.PROAR_PRIMARY_COMPANY_SLUG||"polartech").trim().toLowerCase();
  const canonical=String(process.env.PROAR_PRIMARY_COMPANY_ID||"polartech-principal").replace(/[^a-z0-9_-]/gi,"").slice(0,80)||"polartech-principal";
  const expected=String(access.session.companySlug||"").trim().toLowerCase()===slug?canonical:access.companyId;
  const operational=body.state as ActionState&{_companyId?:string};
  if(!result.ok||body.canonicalCompanyId!==expected||!operational||operational._companyId&&operational._companyId!==expected||!Array.isArray(operational.customers)||!Array.isArray(operational.serviceOrders)||!operational.moduleRecords)return reply({error:"Base operacional indisponível ou não confirmada."},503);
  const context=prospectVisitContext(state,x.planId,x.leadId,operational);
  const chat=await readChat(access.companyId,context.phone);
  if(chat?.optOut||chat?.marketingConsent?.status==="revoked")return reply({error:"Contato com recusa registrada."},409);
  if(x.action==="context")return reply({context,mode:"review-only"});
  if(typeof x.date!=="string"||typeof x.time!=="string"||typeof x.duration!=="number"||typeof x.tech!=="string"||typeof x.address!=="string"||x.address.length>500||x.tech.length>150||x.date.length!==10||x.time.length!==5)return reply({error:"Confira os campos da visita."},400);
  const input:VisitInput={planId:x.planId,leadId:x.leadId,date:x.date,time:x.time,duration:x.duration,tech:x.tech,address:x.address};
  try{return reply({...checkProspectVisit(state,operational,input,randomUUID()),checkedAt:new Date().toISOString(),mode:"review-only"});}
  catch(e){return reply({error:e instanceof Error?e.message:"Horário não validado.",reserved:false},409);}
 }catch(e){return reply({error:e instanceof AuthRequestError?e.message:"Não foi possível validar a visita. Confira cadastro, qualificação, bloqueios e programação.",reserved:false},e instanceof AuthRequestError?e.status:409);}
}
