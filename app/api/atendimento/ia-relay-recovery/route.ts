import {NextRequest,NextResponse} from "next/server";
import {chatAccess,readChat,changeChat} from "@/lib/chatdesk-store";
import {readTechnicalRelay,finalizeTechnicalRelayDispatch} from "@/lib/proar-technical-relay-store";
import {technicalDispatchMessageId} from "@/lib/proar-technical-dispatch-history";
import {reconcileRelayHistory,releaseTechnicalOwner,closeUncertainTechnicalOwner} from "@/lib/proar-technical-recovery";
import {readVerifiedJobAcceptance} from "@/lib/proar-verified-job-acceptance-store";
import {additionalChannel} from "@/lib/whatsapp-channel-identity";
import {verifiedWhatsAppOrigin} from "@/lib/whatsapp-account-origin";
import {evolutionConnection,assertActiveWhatsAppCompany} from "@/lib/evolution-tenant";
import {extraEvolutionConfig} from "@/lib/evolution-extra-channel";
export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:NextRequest){
 const a=chatAccess(request);
 if(!a?.actor.admin||request.headers.get("X-Proar-Company-ID")!==a.companyId||request.headers.get("sec-fetch-site")!=="same-origin"||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Operação restrita à gestão."},403);
 try{
  const raw=await request.text();if(raw.length>2048)return reply({error:"Solicitação muito grande."},413);
  const body=JSON.parse(raw),{action,phone,channel:channelName,accountNumber,reference,revision}=body??{};
  if(!["reconcile","release","close_uncertain"].includes(action)||typeof phone!=="string"||typeof accountNumber!=="string"||![phone,accountNumber].every(p=>/^[1-9]\d{9,14}$/.test(p))||!["principal","2","3","4"].includes(channelName)||typeof reference!=="string"||! /^[A-F0-9]{12}$/.test(reference)||!Number.isSafeInteger(revision))return reply({error:"Dados de atendimento inválidos."},422);
  await assertActiveWhatsAppCompany(a.companyId);
  const channel=channelName==="principal"?undefined:additionalChannel(channelName),config=channel?extraEvolutionConfig(a.companyId,channel):(await evolutionConnection(a.companyId))?.config;
  if(!config)return reply({error:"Conexão indisponível."},409);
  const [origin,chat,record]=await Promise.all([verifiedWhatsAppOrigin(config,channel??"principal"),readChat(a.companyId,phone,channel),readTechnicalRelay(a.companyId,reference)]);
  if(!chat||chat.revision!==revision||chat.companyId!==a.companyId||chat.phone!==phone||chat.technicalRelayOwner?.reference!==reference||!record||record.state.customerPhone!==phone||origin.accountNumber!==accountNumber||record.state.connection.accountNumber!==accountNumber||record.state.connection.channel!==origin.channel||record.state.connection.instance!==origin.instance)return reply({error:"Atendimento ou origem mudou. Atualize a conversa."},409);
  if(action==="close_uncertain"&&(body.acknowledgeUncertain!==true||typeof body.reason!=="string"||body.reason.trim().length<10||body.reason.length>240))return reply({error:"Confirme que a entrega não foi comprovada e informe o motivo."},422);
  let providerId:string|null=null;
  if(action==="reconcile"||action==="close_uncertain"){
   const p=record.state.pendingDispatch,m=p&&chat.messages.find(m=>m.id===technicalDispatchMessageId(p.requestId));
   if(!p||!m)return reply({error:"Nenhum envio pendente com reserva comprovada."},409);
   providerId=await readVerifiedJobAcceptance({companyId:a.companyId,sourceId:"technical-response:"+p.requestId,origin,phone,text:p.text,reservedAt:m.at});
   if(action==="reconcile"&&!providerId)return reply({error:"Aceite não comprovado. Não reenvie automaticamente; confira o WhatsApp original."},409);
   if(action==="close_uncertain"&&providerId)return reply({error:"Há aceite comprovado. Use Conferir envio original."},409);
  }
  const [fresh,live]=await Promise.all([readTechnicalRelay(a.companyId,reference),verifiedWhatsAppOrigin(config,channel??"principal")]);
  if(!fresh||fresh.revision!==record.revision||live.accountNumber!==origin.accountNumber||live.instance!==origin.instance)return reply({error:"Protocolo ou conexão mudou."},409);
  const result=await changeChat(a.companyId,phone,c=>{
   if(!c||c.revision!==revision)return null;
   return action==="release"?releaseTechnicalOwner(c,fresh,live,a.actor.username,Date.now()):action==="close_uncertain"?closeUncertainTechnicalOwner(c,fresh,live,a.actor.username,body.reason,Date.now()):providerId?reconcileRelayHistory(c,fresh,live,providerId,Date.now()):null;
  },channel);
  if(!result.changed||!result.chat)return reply({error:"Não foi possível comprovar a operação na revisão atual."},409);
  if(action==="reconcile"&&(!providerId||!await finalizeTechnicalRelayDispatch(fresh,result.chat,providerId)))return reply({error:"Histórico conferido; protocolo ainda pendente de confirmação. Atualize antes de repetir."},409);
  return reply({saved:true,message:action==="release"?"Ponte encerrada. A IA permanece pausada até liberação expressa." :action==="close_uncertain"?"Ponte encerrada sem reenviar. Entrega não confirmada; IA permanece pausada.":"Aceite original conciliado. Nenhuma mensagem reenviada."});
 }catch{return reply({error:"Não foi possível confirmar a operação."},503);}
}
