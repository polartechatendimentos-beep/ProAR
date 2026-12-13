import {NextRequest,NextResponse} from "next/server";
import {GET as getState,PUT as putState} from "../../../state/route";
import {chatAccess,readChat} from "@/lib/chatdesk-store";
import {hasPermission} from "@/lib/permissions";
import {readAuthBody,AuthRequestError} from "@/lib/auth-request-security";
import {readProspectState} from "@/lib/chatdesk-prospect-store";
import {prepareProspectQuote} from "@/lib/chatdesk-prospect-quote";
import {stateSaveOutcome,type ConfirmedState} from "@/lib/state-save-confirmation";
export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:NextRequest){
 if(request.headers.get("sec-fetch-site")!=="same-origin"||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Origem inválida."},403);
 const access=chatAccess(request);
 if(!access?.actor.admin||!(["clientes.visualizar","comercial.editar"] as const).every(p=>hasPermission(access.session,p)))return reply({error:"Acesso administrativo comercial necessário."},403);
 try{
  const x=await readAuthBody(request);
  if(Object.keys(x).some(k=>!["action","planId","leadId","prospectRevision","erpRevision","customerId","similarConfirmed"].includes(k))||typeof x.planId!=="string"||typeof x.leadId!=="string"||x.planId.length>36||x.leadId.length>80||!["preview","save"].includes(String(x.action)))return reply({error:"Solicitação inválida."},400);
  const {state}=await readProspectState(access.companyId);
  const response=await getState(request),body=await response.json();
  const slug=String(process.env.PROAR_PRIMARY_COMPANY_SLUG||"polartech").trim().toLowerCase();
  const canonical=String(process.env.PROAR_PRIMARY_COMPANY_ID||"polartech-principal").replace(/[^a-z0-9_-]/gi,"").slice(0,80)||"polartech-principal";
  const expected=String(access.session.companySlug||"").trim().toLowerCase()===slug?canonical:access.companyId;
  const operational=body.state as ConfirmedState;
  if(!response.ok||body.canonicalCompanyId!==expected||!operational||operational._companyId&&operational._companyId!==expected||!Number.isSafeInteger(operational._revision)||!Array.isArray(operational.customers)||!Array.isArray(operational.serviceOrders)||!operational.moduleRecords)return reply({error:"Base operacional indisponível."},503);
  let prepared:ReturnType<typeof prepareProspectQuote>;
  try{prepared=prepareProspectQuote(state,operational,x.planId,x.leadId);}catch(e){return reply({error:e instanceof Error?e.message:"Oportunidade indisponível."},409);}
  const chat=await readChat(access.companyId,prepared.phone);
  if(chat?.optOut||chat?.marketingConsent?.status==="revoked")return reply({error:"Contato com recusa registrada."},409);
  const preview={id:prepared.id,customerId:prepared.customerId,customerName:prepared.customerName,leadName:prepared.leadName,service:prepared.service,similar:prepared.similar,replay:prepared.replay,prospectRevision:state.revision,erpRevision:operational._revision};
  if(x.action==="preview")return reply({preview});
  if(x.customerId!==prepared.customerId||x.prospectRevision!==state.revision||x.erpRevision!==operational._revision)return reply({error:"Os registros mudaram. Confira a proposta novamente."},409);
  if(prepared.replay)return reply({saved:true,replay:true,id:prepared.id});
  if(prepared.similar.length&&x.similarConfirmed!==true)return reply({error:"Confira os orçamentos existentes antes de confirmar."},409);
  const headers=new Headers(request.headers);headers.set("content-type","application/json");headers.delete("content-length");
  const saved=await putState(new NextRequest(new URL("/api/state",request.url),{method:"PUT",headers,body:JSON.stringify({...prepared.next,_baseRevision:operational._revision})}));
  const result=await saved.json().catch(()=>null),confirmed=stateSaveOutcome(saved.status,result,operational._revision);
  if(!confirmed.confirmed)return reply({error:confirmed.error},saved.ok?409:saved.status);
  const matches=(confirmed.state.moduleRecords["Orçamentos"]||[]).filter(q=>q.id===prepared.id&&q.prospectOpportunityKey===prepared.key&&q.customerId===prepared.customerId);
  if(matches.length!==1)return reply({error:"Gravação sem confirmação. Consulte Orçamentos antes de repetir."},409);
  return reply({saved:true,id:prepared.id,replay:false});
 }catch(e){return reply({error:e instanceof AuthRequestError?e.message:"Não foi possível confirmar a proposta. Consulte o ERP antes de repetir."},e instanceof AuthRequestError?e.status:503);}
}
