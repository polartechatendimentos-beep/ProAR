import {NextRequest,NextResponse} from "next/server";
import {chatAccess,readChat} from "@/lib/chatdesk-store";
import {canReadChat} from "@/lib/chatdesk-local";
import {hasPermission} from "@/lib/permissions";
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
  return reply(buildAttendanceSystemContext(data.state as ActionState,latest));
 }catch{return reply({error:"Consulta de OS indisponível."},503);}
}
