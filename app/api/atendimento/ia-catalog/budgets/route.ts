import {NextRequest,NextResponse} from "next/server";
import {chatAccess,readChat} from "@/lib/chatdesk-store";
import {canReadChat} from "@/lib/chatdesk-local";
import {hasPermission} from "@/lib/permissions";
import {loadAutonomousState} from "@/lib/proar-autonomous-store";
import {verifiedContextEvent} from "@/lib/proar-attendance-system-context";
import {savedQuoteContext} from "@/lib/proar-attendance-saved-quotes";
import {additionalChannel} from "@/lib/whatsapp-channel-identity";
import {evolutionConnection,assertActiveWhatsAppCompany} from "@/lib/evolution-tenant";
import {extraEvolutionConfig} from "@/lib/evolution-extra-channel";
import {verifiedWhatsAppOrigin} from "@/lib/whatsapp-account-origin";
export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
/** Read-only lookup of saved budgets from the current proven physical account.
 * No public links, documents, contact address, messages or quote mutation. */
export async function GET(request:NextRequest){
 const a=chatAccess(request);
 if(!a||request.headers.get("X-Proar-Company-ID")!==a.companyId||!hasPermission(a.session,"comercial.editar")||!hasPermission(a.session,"clientes.visualizar")||/^(tecnico|prestador)/.test(a.session.role.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase()))return reply({error:"Sem permissão para consultar orçamentos deste cliente."},403);
 const entitled=a.session.entitledModules;
 if(Array.isArray(entitled)&&(!entitled.includes("Orçamentos")||!entitled.includes("Clientes")))return reply({error:"Consulta indisponível no plano."},403);
 const q=request.nextUrl.searchParams,companyId=q.get("companyId"),phone=q.get("phone"),channelName=q.get("channel"),accountNumber=q.get("accountNumber"),eventId=q.get("eventId");
 if(companyId!==a.companyId||!phone||!accountNumber||![phone,accountNumber].every(n=>/^[1-9]\d{9,14}$/.test(n))||!channelName||!["principal","2","3","4"].includes(channelName)||!eventId||eventId.length>150)return reply({error:"Origem ou conversa inválida."},422);
 const channel=channelName==="principal"?undefined:additionalChannel(channelName);
 try{
  await assertActiveWhatsAppCompany(a.companyId);
  const chat=await readChat(a.companyId,phone,channel);
  if(!chat||chat.phone!==phone||!canReadChat(a.actor,chat))return reply({error:"Atendimento indisponível."},404);
  const config=channel?extraEvolutionConfig(a.companyId,channel):(await evolutionConnection(a.companyId))?.config;
  if(!config)return reply({error:"Conexão indisponível."},409);
  const origin=await verifiedWhatsAppOrigin(config,channel??"principal");
  const valid=(c:typeof chat)=>c.phone===phone&&canReadChat(a.actor,c)&&verifiedContextEvent(c,a.companyId,channelName,accountNumber,eventId)&&c.messages.find(m=>m.id===eventId)?.origin?.instance===origin.instance;
  if(origin.accountNumber!==accountNumber||!valid(chat))return reply({error:"Conversa ou conta mudou. Atualize antes de consultar."},409);
  const {state}=await loadAutonomousState(a.companyId);
  const context=savedQuoteContext(state,phone);
  const [after,live]=await Promise.all([readChat(a.companyId,phone,channel),verifiedWhatsAppOrigin(config,channel??"principal")]);
  if(!after||!valid(after)||live.accountNumber!==accountNumber||live.instance!==origin.instance)return reply({error:"Conversa mudou durante a consulta."},409);
  return reply({context,eventId,accountNumber});
 }catch{return reply({error:"Não foi possível consultar os orçamentos da empresa."},503);}
}
