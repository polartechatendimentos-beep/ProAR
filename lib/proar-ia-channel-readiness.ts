import type {LocalChatSettings} from "./chatdesk-local.ts";
type Account={channel:string;accountNumber?:string;conflict?:boolean;label?:string};
export type ChannelReadinessState="unverified"|"conflict"|"assisted"|"paused"|"pilot"|"enabled";
const channels=["principal","2","3","4"] as const;
const validNumber=(v:unknown):v is string=>typeof v==="string"&&/^[1-9]\d{9,14}$/.test(v);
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
  if(channel!=="principal")return row("assisted","Sugestões contextuais, consulta cadastral e ações do ERP com revisão humana. Envio autônomo não está disponível neste canal.");
  if(!config)return row("unverified","Configuração salva ainda não confirmada.");
  if(!config.botEnabled||!config.botActivatedAt||!Number.isFinite(Date.parse(config.botActivatedAt)))return row("paused","Respostas automáticas desativadas ou sem ativação confirmada; modo assistido disponível.");
  const prices=Boolean(config.autonomous?.enabled&&config.autonomous.serviceIds.length);
  const booking=Boolean(prices&&config.autonomous?.bookingEnabled);
  if(config.botTestPhone)return row("pilot","Somente o contato de teste recebe respostas automáticas.",prices,booking);
  return row("enabled","Respostas automáticas configuradas para mensagens elegíveis deste número. Entrega real precisa ser conferida.",prices,booking);
 });
}
