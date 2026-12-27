import {NextRequest,NextResponse} from "next/server";
import {chatAccess,readChat} from "@/lib/chatdesk-store";
import {canReadChat} from "@/lib/chatdesk-local";
import {hasPermission,type Permission} from "@/lib/permissions";
import {loadAutonomousState} from "@/lib/proar-autonomous-store";
import {databaseFetch,commitNeonOperationalState,PRIMARY_DATABASE_URL} from "@/lib/supabase-rest";
import {prepareOperationalState,independentOperationalRows} from "@/lib/operational-ledger";
import {planOrderNote,persistedOrderNote,reportNoteText,validNoteOrderId} from "@/lib/proar-attendance-order-note";
import {GET as getState} from "../../state/route";
import {verifiedContextEvent,buildAttendanceSystemContext} from "@/lib/proar-attendance-system-context";
import type {ActionState} from "@/lib/chatdesk-actions";
import {assertActiveWhatsAppCompany,evolutionConnection} from "@/lib/evolution-tenant";
import {extraEvolutionConfig} from "@/lib/evolution-extra-channel";
import {verifiedWhatsAppOrigin} from "@/lib/whatsapp-account-origin";
import type {AdditionalWhatsAppChannel} from "@/lib/whatsapp-channel-identity";
const reply=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 const access=chatAccess(request);if(!access)return reply({error:"Acesso ao atendimento não autorizado."},403);
 const query=request.nextUrl.searchParams,company=query.get("companyId"),channel=query.get("channel"),phone=query.get("phone"),account=query.get("accountNumber"),eventId=query.get("eventId");
 if(company!==access.companyId||request.headers.get("X-Proar-Company-ID")!==access.companyId)return reply({error:"Acesso negado para outra empresa."},403);
 if(!hasPermission(access.session,"clientes.visualizar")||!hasPermission(access.session,"os.visualizar"))return reply({error:"Seu perfil não permite consultar clientes e OS."},403);
 const modules=access.session.entitledModules;
 if(Array.isArray(modules)&&(!modules.includes("Clientes")||!modules.includes("Ordens de serviço")))return reply({error:"Consulta não disponível no plano."},403);
 if(!channel||!["principal","2","3","4"].includes(channel)||!phone||!account||![phone,account].every(s=>/^[1-9]\d{9,14}$/.test(s))||!eventId||eventId.length>150||query.has("include"))return reply({error:"Origem ou contato inválido."},422);
 try{
  await assertActiveWhatsAppCompany(access.companyId);
  const additional=channel==="principal"?undefined:channel as AdditionalWhatsAppChannel;
  const loadConfig=async()=>additional?extraEvolutionConfig(access.companyId,additional):(await evolutionConnection(access.companyId))?.config;
  const config=await loadConfig();
  if(!config)return reply({error:"Conexão indisponível."},409);
  const origin=await verifiedWhatsAppOrigin(config,additional??"principal");
  const chat=await readChat(access.companyId,phone,additional);
  if(!chat||chat.phone!==phone||!canReadChat(access.actor,chat))return reply({error:"Atendimento indisponível."},404);
  const valid=(current:typeof chat)=>current.phone===phone&&canReadChat(access.actor,current)&&verifiedContextEvent(current,company,channel,account,eventId)&&current.messages.find(m=>m.id===eventId)?.origin?.instance===origin.instance;
  if(origin.accountNumber!==account||!valid(chat))return reply({error:"A conversa ou a origem mudou. Atualize antes de consultar."},409);
  const response=await getState(request),data=await response.json();
  if(!response.ok||!data.state||data.canonicalCompanyId!==access.companyId||data.state._companyId&&data.state._companyId!==access.companyId)return reply({error:"Não foi possível confirmar a base da empresa."},503);
  const nextConfig=await loadConfig();
  if(!nextConfig)return reply({error:"Conexão mudou durante a consulta."},409);
  const [latest,live]=await Promise.all([readChat(access.companyId,phone,additional),verifiedWhatsAppOrigin(nextConfig,additional??"principal")]);
  if(!latest||!valid(latest)||live.accountNumber!==account||live.instance!==origin.instance)return reply({error:"Conversa ou conta mudou durante a consulta."},409);
  const context=buildAttendanceSystemContext(data.state as ActionState,latest);
  const canRecord=hasPermission(access.session,"os.editar")&&access.actor.canWrite&&(access.actor.admin||access.actor.writeSectors.includes(latest.sector))&&(!latest.assignee||latest.assignee===access.actor.username||access.actor.admin);
  return reply({...context,reportNote:canRecord?reportNoteText(latest,eventId):null});
 }catch{return reply({error:"Consulta de OS indisponível."},503);}
}

/** Authorized employee explicitly confirms the selected current message.
 * Native operational ledger, durable CAS, idempotent timeline event;
 * no status, price, schedule or customer-visible message changes. */
export async function POST(request:NextRequest){
 const access=chatAccess(request);
 if(!access||!hasPermission(access.session,"os.editar")||!access.actor.canWrite)return reply({error:"Sem permissão para registrar a nota."},403);
 let body:Record<string,unknown>;
 try{const parsed=await request.json();if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw Error();body=parsed;}catch{return reply({error:"Registro inválido."},422);}
 if(body.confirmed!==true||!validNoteOrderId(body.orderId)||typeof body.expectedText!=="string"||body.expectedText.length>600)return reply({error:"Confirme a OS e o relato."},422);
 const q=request.nextUrl.searchParams,phone=q.get("phone"),account=q.get("accountNumber"),channel=q.get("channel"),eventId=q.get("eventId");
 if(!phone||!account||!channel||!eventId)return reply({error:"Origem inválida."},422);
 const selected=body.orderId,expectedText=body.expectedText;
 const scoped=await GET(request);
 if(!scoped.ok)return scoped;
 const view=await scoped.json();
 if(view.reportNote!==expectedText||view.status!=="found"||!view.orders?.some((o:{id:string})=>o.id===selected))return reply({error:"Identidade, relato ou OS mudou. Atualize a consulta."},409);
 try{
  const additional=channel==="principal"?undefined:channel as AdditionalWhatsAppChannel;
  const [chat,storage]=await Promise.all([readChat(access.companyId,phone,additional),loadAutonomousState(access.companyId)]);
  if(!chat||chat.companyId!==access.companyId||chat.phone!==phone||!canReadChat(access.actor,chat)||!access.actor.admin&&!access.actor.writeSectors.includes(chat.sector)||chat.assignee&&chat.assignee!==access.actor.username&&!access.actor.admin)return reply({error:"Atendimento não autorizado."},403);
  const plan=planOrderNote(storage.state,chat,account,channel,eventId,selected,expectedText);
  if(plan.replay)return reply({saved:true,replay:true});
  const validated=prepareOperationalState(storage.state,plan.next,{username:access.session.username,displayName:access.session.displayName,can:permission=>hasPermission(access.session,permission as Permission)});
  if(!persistedOrderNote(validated.serviceOrders??[],selected,plan.id,plan.note))return reply({error:"Validação da nota não confirmada."},409);
  const fresh=await GET(request);
  if(!fresh.ok)return fresh;
  const latest=await fresh.json();
  if(latest.reportNote!==expectedText||latest.status!=="found"||!latest.orders?.some((o:{id:string})=>o.id===selected))return reply({error:"A conversa mudou antes de salvar."},409);
  const revision=Number(storage.state._revision),payload={...validated,_revision:revision+1,_companyId:access.companyId,_updatedAt:new Date().toISOString()};
  const result=storage.db.url===PRIMARY_DATABASE_URL
   ?await commitNeonOperationalState(storage.id,revision,payload,independentOperationalRows(access.companyId,payload,storage.state))
   :await (async()=>{const res=await databaseFetch(storage.url+"?id=eq."+encodeURIComponent(storage.id)+"&payload->>_revision=eq."+revision+"&select=payload",{method:"PATCH",headers:{...storage.headers,Prefer:"return=representation"},body:JSON.stringify({payload,updated_at:payload._updatedAt})});if(!res.ok)return null;const rows=await res.json();return Array.isArray(rows)&&rows.length===1?rows[0]?.payload:null;})();
  if(!result||!Array.isArray(result.serviceOrders)||!persistedOrderNote(result.serviceOrders,selected,plan.id,plan.note))return reply({error:"Não foi possível confirmar o salvamento. Atualize antes de tentar novamente."},409);
  return reply({saved:true});
 }catch{return reply({error:"Nota não confirmada. Confira a OS antes de repetir."},409);}
}
