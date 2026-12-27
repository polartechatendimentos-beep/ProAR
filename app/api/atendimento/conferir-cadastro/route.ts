import {NextRequest,NextResponse} from "next/server";
import {chatAccess,readChat} from "@/lib/chatdesk-store";
import {canReadChat} from "@/lib/chatdesk-local";
import {hasPermission} from "@/lib/permissions";
import {assertActiveWhatsAppCompany,evolutionConnection} from "@/lib/evolution-tenant";
import {extraEvolutionConfig} from "@/lib/evolution-extra-channel";
import {additionalChannel} from "@/lib/whatsapp-channel-identity";
import {verifiedWhatsAppOrigin} from "@/lib/whatsapp-account-origin";
import {inboundMatchTarget,matchInboundCustomer} from "@/lib/proar-inbound-customer";
import {customerCoverageSummary} from "@/lib/proar-customer-coverage-summary";
import {customerHistorySummary} from "@/lib/proar-customer-history-summary";
import {loadAutonomousState} from "@/lib/proar-autonomous-store";

export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const validPhone=(s:string|null):s is string=>Boolean(s&&/^[1-9]\d{9,14}$/.test(s));
/** On-demand read only. Never updates a customer, OS or chat and never sends a message. */
export async function GET(request:NextRequest){
 const a=chatAccess(request);
 if(!a||request.headers.get("X-Proar-Company-ID")!==a.companyId||!hasPermission(a.session,"clientes.visualizar")||!hasPermission(a.session,"os.visualizar"))return reply({error:"Sem permissão para conferir cadastro e OS."},403);
 const query=request.nextUrl.searchParams,phone=query.get("phone"),account=query.get("account"),eventId=query.get("event"),selected=query.get("channel");
 if(!validPhone(phone)||!validPhone(account)||!eventId||eventId.length>200||!selected||!["principal","2","3","4"].includes(selected))return reply({error:"Conversa ou número inválido."},422);
 const channel=selected==="principal"?undefined:additionalChannel(selected);
 try{
  await assertActiveWhatsAppCompany(a.companyId);
  const current=await readChat(a.companyId,phone,channel);
  if(!current||!canReadChat(a.actor,current))return reply({error:"Conversa indisponível."},404);
  const config=channel?extraEvolutionConfig(a.companyId,channel):(await evolutionConnection(a.companyId))?.config;
  if(!config)return reply({error:"Conexão de WhatsApp indisponível."},409);
  const origin=await verifiedWhatsAppOrigin(config,channel??"principal");
  if(origin.accountNumber!==account||!inboundMatchTarget(current,a.companyId,phone,origin,eventId))return reply({error:"Origem ou mensagem mudou. Atualize a conversa antes de conferir."},409);
  const {state}=await loadAutonomousState(a.companyId);
  const checkedAt=new Date().toISOString(),{status,orders}=matchInboundCustomer(state.customers,phone,state.serviceOrders);
  const history=customerHistorySummary(state,phone,hasPermission(a.session,"equipamentos.visualizar"),new Date(checkedAt));
  const pmocAllowed=a.actor.admin||(a.session.permissions??[]).some(p=>p.trim().toLocaleLowerCase("pt-BR")==="pmoc e conformidade:visualizar");
  const coverage=customerCoverageSummary(state,phone,{locations:true,pmoc:pmocAllowed,publicContracts:hasPermission(a.session,"licitacoes.visualizar")},new Date(checkedAt));
  const after=await readChat(a.companyId,phone,channel);
  const live=await verifiedWhatsAppOrigin(config,channel??"principal");
  if(!after||!canReadChat(a.actor,after)||live.accountNumber!==account||live.instance!==origin.instance||!inboundMatchTarget(after,a.companyId,phone,live,eventId))return reply({error:"A conversa mudou durante a consulta. Atualize e tente novamente."},409);
  return reply({match:{status,orders,...(history?{history}:{}),...(coverage?{coverage}:{}),companyId:a.companyId,phone,channel:live.channel,accountNumber:account,instance:live.instance,sourceEventId:eventId,checkedAt}});
 }catch{return reply({error:"Não foi possível consultar o cadastro e as OS. Nenhum registro foi alterado."},503);}
}
