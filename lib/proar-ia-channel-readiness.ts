import type {LocalChatSettings} from "./chatdesk-local.ts";
import type {ChannelProfile} from "./whatsapp-channel-profile";
export type AdditionalPilotStatus="server_disabled"|"not_configured"|"account_changed"|"configured"|"unknown";
type Account={channel:string;accountNumber?:string;conflict?:boolean;label?:string;pilotStatus?:AdditionalPilotStatus};
export type ChannelReadinessState="unverified"|"conflict"|"assisted"|"paused"|"pilot"|"enabled";
const channels=["principal","2","3","4"] as const;
const validNumber=(v:unknown):v is string=>typeof v==="string"&&/^[1-9]\d{9,14}$/.test(v);
/** Consultive status only. No authorization, delivery or message is performed here. */
export function additionalPilotStatus(enabled:boolean,origin:{channel:string;accountNumber?:string;instance?:string}|undefined,profile:ChannelProfile|undefined):AdditionalPilotStatus{
 if(!enabled)return "server_disabled";
 if(!origin||!validNumber(origin.accountNumber)||!origin.instance||!profile)return "unknown";
 const pin=profile.assistantPilot;
 if(!pin)return "not_configured";
 if(profile.channelId!==origin.channel||pin.accountNumber!==origin.accountNumber||pin.instance!==origin.instance||!Number.isFinite(Date.parse(pin.activatedAt)))return "account_changed";
 return "configured";
}
/** Readiness from the saved configuration and verified account list only.
 * Enabled configuration is not proof of webhook delivery or a successful response. */
export function iaChannelReadiness(companyId:string,accounts:readonly Account[],available:boolean,settings?:LocalChatSettings){
 const config=available&&settings?.companyId===companyId?settings:null;
 return channels.map(channel=>{
  const rows=accounts.filter(a=>a.channel===channel),account=rows[0];
  const number=account?.accountNumber;
  const conflict=Boolean(available&&(rows.length>1||account?.conflict||validNumber(number)&&accounts.filter(a=>a.accountNumber===number).length!==1));
  const verified=available&&!conflict&&rows.length===1&&validNumber(number);
  const base={channel,label:verified&&account.label?account.label:channel==="principal"?"Canal original":"WhatsApp "+channel,number:verified?number:undefined};
  const row=(state:ChannelReadinessState,description:string,prices=false,booking=false)=>({...base,state,description,prices,booking});
  if(conflict)return row("conflict","Mais de uma conexão usa o mesmo número. Confira antes de atender.");
  if(!verified)return row("unverified","Número ainda não confirmado pela integração.");
  if(channel!=="principal"){
   if(account.pilotStatus==="server_disabled")return row("assisted","Atendimento assistido. O piloto deste canal ainda não está liberado pelo ambiente operacional.");
   if(account.pilotStatus==="unknown")return row("assisted","Atendimento assistido. A configuração do piloto não pôde ser confirmada.");
   if(account.pilotStatus==="account_changed")return row("assisted","Atendimento assistido. A origem do piloto salvo não corresponde à conexão atual; confira antes de ativar.");
   if(account.pilotStatus!=="configured")return row("assisted","Atendimento assistido. Piloto deste número ainda não confirmado; revise na caixa correspondente.");
   if(!config||!config.botEnabled||!Number.isFinite(Date.parse(config.botActivatedAt||""))||!validNumber(config.botTestPhone))return row("assisted","Piloto salvo, mas as regras gerais ou o contato de teste não estão confirmados. Atendimento assistido.");
   const prices=Boolean(config.autonomous?.enabled&&config.autonomous.serviceIds.length);
   return row("pilot","Piloto salvo para esta conexão real, limitado ao contato de teste. Entrega real precisa ser conferida.",prices,Boolean(prices&&config.autonomous?.bookingEnabled));
  }
  if(!config)return row("unverified","Configuração salva ainda não confirmada.");
  if(!config.botEnabled||!config.botActivatedAt||!Number.isFinite(Date.parse(config.botActivatedAt)))return row("paused","Respostas automáticas desativadas ou sem ativação confirmada; modo assistido disponível.");
  const prices=Boolean(config.autonomous?.enabled&&config.autonomous.serviceIds.length);
  const booking=Boolean(prices&&config.autonomous?.bookingEnabled);
  if(config.botTestPhone)return row("pilot","Somente o contato de teste recebe respostas automáticas.",prices,booking);
  return row("enabled","Respostas automáticas configuradas para mensagens elegíveis deste número. Entrega real precisa ser conferida.",prices,booking);
 });
}
