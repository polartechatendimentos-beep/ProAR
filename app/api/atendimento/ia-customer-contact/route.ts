import {NextRequest,NextResponse} from "next/server";
import {chatAccess,readChat,changeChat} from "@/lib/chatdesk-store";
import {hasPermission,type Permission} from "@/lib/permissions";
import {canReadChat,type ChatConversation} from "@/lib/chatdesk-local";
import {activeTechnicalChatOwner} from "@/lib/proar-technical-chat-owner-state";
import {prepareStaffCustomerContactProposal,prepareConfirmedCustomerContactUpdate,persistedCustomerContactUpdate} from "@/lib/proar-customer-contact-update";
import {inboundMatchTarget} from "@/lib/proar-inbound-customer";
import {loadAutonomousState} from "@/lib/proar-autonomous-store";
import {prepareOperationalState,independentOperationalRows} from "@/lib/operational-ledger";
import {databaseFetch,commitNeonOperationalState,PRIMARY_DATABASE_URL} from "@/lib/supabase-rest";
import {assertActiveWhatsAppCompany,evolutionConnection} from "@/lib/evolution-tenant";
import {extraEvolutionConfig} from "@/lib/evolution-extra-channel";
import {additionalChannel} from "@/lib/whatsapp-channel-identity";
import {verifiedWhatsAppOrigin} from "@/lib/whatsapp-account-origin";
export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
/** Staff verifies holder separately; no automatic identity assertion from a
 * phone number. Preparation only creates a scoped draft. Commitment requires
 * the accepted proposal and explicit customer confirmation in original chat. */
export async function POST(request:NextRequest){
 const access=chatAccess(request);
 if(!access||request.headers.get("X-Proar-Company-ID")!==access.companyId||request.headers.get("sec-fetch-site")!=="same-origin"||request.headers.get("origin")!==request.nextUrl.origin||!access.actor.canWrite||!hasPermission(access.session,"clientes.visualizar")||!hasPermission(access.session,"clientes.editar"))return reply({error:"Sem permissão para alterar cadastro."},403);
 if(Array.isArray(access.session.entitledModules)&&!access.session.entitledModules.includes("Clientes"))return reply({error:"Cadastro indisponível no plano."},403);
 try{
  const raw=await request.text();if(raw.length>4096)return reply({error:"Solicitação muito grande."},413);
  const {action,phone,channel:channelName,accountNumber,eventId,requestId,holderVerified,reference}=JSON.parse(raw)??{};
  if(!["prepare","commit"].includes(action)||holderVerified!==true||typeof phone!=="string"||typeof accountNumber!=="string"||![phone,accountNumber].every(p=>/^[1-9]\d{9,14}$/.test(p))||!["principal","2","3","4"].includes(channelName)||typeof eventId!=="string"||!eventId||eventId.length>200||typeof requestId!=="string"||! /^[a-f0-9-]{36}$/i.test(requestId))return reply({error:"Confirme a identidade do titular e a mensagem."},422);
  const channel=channelName==="principal"?undefined:additionalChannel(channelName);
  await assertActiveWhatsAppCompany(access.companyId);
  const config=channel?extraEvolutionConfig(access.companyId,channel):(await evolutionConnection(access.companyId))?.config;
  if(!config)return reply({error:"Conexão indisponível."},409);
  const origin=await verifiedWhatsAppOrigin(config,channel??"principal");
  const allowed=(chat:ChatConversation|null)=>Boolean(chat&&canReadChat(access.actor,chat)&&(access.actor.admin||access.actor.writeSectors.includes(chat.sector))&&(!chat.assignee||chat.assignee===access.actor.username||access.actor.admin)&&!activeTechnicalChatOwner(chat,Date.now())&&!chat.optOut&&chat.stage!=="Concluído"&&inboundMatchTarget(chat,access.companyId,phone,origin,eventId));
  const [chat,storage]=await Promise.all([readChat(access.companyId,phone,channel),loadAutonomousState(access.companyId)]);
  if(!chat||origin.accountNumber!==accountNumber||!allowed(chat))return reply({error:"Atendimento ou número mudou. Confira a conversa."},409);
  if(action==="prepare"){
   const event=chat.messages.find(m=>m.id===eventId&&m.direction==="in");
   if(!event||chat.messages.filter(m=>m.direction==="in"||m.direction==="out").at(-1)?.id!==eventId)return reply({error:"Use a solicitação atual do cliente."},409);
   const prior=chat.customerContactProposal;
   if(prior&&prior.expiresAt>Date.now()){
    if(prior.sourceEventId===eventId&&prior.reviewer===access.actor.username&&prior.origin.accountNumber===origin.accountNumber&&prior.origin.instance===origin.instance)return reply({reference:prior.reference,requestId:prior.requestId,draft:prior.proposalText,expiresAt:prior.expiresAt});
    return reply({error:"Já existe uma proposta em conferência. Aguarde a conclusão ou expiração."},409);
   }
   const proposal=prepareStaffCustomerContactProposal(storage.state,access.companyId,chat,origin,event,requestId,Date.now(),access.actor.username,true);
   if(!proposal)return reply({error:"Não foi possível preparar a alteração. Confira o cadastro, o formato e os vínculos do cliente."},409);
   const fresh=await verifiedWhatsAppOrigin(config,channel??"principal");
   if(fresh.accountNumber!==origin.accountNumber||fresh.instance!==origin.instance)return reply({error:"Número do WhatsApp mudou."},409);
   const saved=await changeChat(access.companyId,phone,c=>c&&c.revision===chat.revision&&allowed(c)?{...c,customerContactProposal:proposal}:null,channel);
   if(!saved.changed||saved.chat?.customerContactProposal?.reference!==proposal.reference)return reply({error:"A proposta não foi registrada. Atualize."},409);
   return reply({reference:proposal.reference,requestId:proposal.requestId,draft:proposal.proposalText,expiresAt:proposal.expiresAt});
  }
  const proposal=chat.customerContactProposal;
  if(!proposal||proposal.reference!==reference||proposal.requestId!==requestId||proposal.origin.accountNumber!==origin.accountNumber||proposal.origin.instance!==origin.instance||proposal.origin.channel!==origin.channel)return reply({error:"Proposta não localizada nesta conta."},409);
  if(persistedCustomerContactUpdate(storage.state,proposal))return reply({saved:true,replay:true,message:"Alteração já confirmada no cadastro."});
  const plan=prepareConfirmedCustomerContactUpdate(storage.state,access.companyId,chat,proposal,eventId,{canEdit:true,holderVerified:true,username:access.actor.username},Date.now());
  if(!plan)return reply({error:"Confirmação, titularidade, cadastro ou revisão mudou. Confira antes de salvar."},409);
  const validated=prepareOperationalState(storage.state,plan.next,{username:access.session.username,displayName:access.session.displayName,can:p=>hasPermission(access.session,p as Permission)});
  if(!validated.customers||!persistedCustomerContactUpdate({customers:validated.customers},proposal))return reply({error:"Alteração não validada pelo ERP."},409);
  const [latest,live]=await Promise.all([readChat(access.companyId,phone,channel),verifiedWhatsAppOrigin(config,channel??"principal")]);
  if(!latest||latest.revision!==chat.revision||!allowed(latest)||latest.customerContactProposal?.requestId!==requestId||live.accountNumber!==origin.accountNumber||live.instance!==origin.instance)return reply({error:"Conversa mudou antes de salvar."},409);
  const revision=Number(storage.state._revision),payload={...validated,_revision:revision+1,_companyId:access.companyId,_updatedAt:new Date().toISOString()};
  const result=storage.db.url===PRIMARY_DATABASE_URL?await commitNeonOperationalState(storage.id,revision,payload,independentOperationalRows(access.companyId,payload,storage.state)):await (async()=>{const r=await databaseFetch(storage.url+"?id=eq."+encodeURIComponent(storage.id)+"&payload->>_revision=eq."+revision+"&select=payload",{method:"PATCH",headers:{...storage.headers,Prefer:"return=representation"},body:JSON.stringify({payload,updated_at:payload._updatedAt})});if(!r.ok)return null;const rows=await r.json();return Array.isArray(rows)&&rows.length===1?rows[0]?.payload:null;})();
  if(!result||!Array.isArray(result.customers)||!persistedCustomerContactUpdate({customers:result.customers},proposal))return reply({error:"Gravação não confirmada. Confira o cadastro antes de repetir."},409);
  return reply({saved:true,message:"Cadastro atualizado com sucesso."});
 }catch{return reply({error:"Operação não confirmada. Confira o cadastro antes de repetir."},503);}
}
