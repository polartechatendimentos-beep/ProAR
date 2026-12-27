import type {ChatConversation} from "./chatdesk-local.ts";
import type {InboxWhatsAppChannel} from "./whatsapp-multi-inbox.ts";
import type {ReceptionHealthInput} from "./chatdesk-reception-health.ts";
export type WhatsAppIntegrationHealth=ReceptionHealthInput&{channel:InboxWhatsAppChannel;accountNumber?:string;conflict?:boolean;unverifiedCount:number};
type Row=Record<string,unknown>;
const object=(value:unknown):Row=>value&&typeof value==="object"&&!Array.isArray(value)?value as Row:{};
export function webhookEvidence(value:unknown,expected:{url:string;token:string}):ReceptionHealthInput["webhook"]{
 const outer=object(value),hook=object(outer.webhook??outer);
 if(typeof hook.enabled!=="boolean")return "unknown";
 return hook.enabled===true&&hook.url===expected.url&&object(hook.headers)["x-proar-webhook-secret"]===expected.token&&Array.isArray(hook.events)&&["MESSAGES_UPSERT","MESSAGES_UPDATE"].every(event=>hook.events instanceof Array&&hook.events.includes(event))&&hook.byEvents!==true?"configured":"needs_setup";
}
export function verifiedInboundEvidence(chats:ChatConversation[],companyId:string,channel:InboxWhatsAppChannel,instance:string,accountNumber:string|undefined,checkedAt:string){
 let latest=-Infinity,unverifiedCount=0;
 const limit=Date.parse(checkedAt);
 for(const chat of chats){
  if(chat.companyId!==companyId||(chat.channelId??"principal")!==channel)continue;
  for(const msg of chat.messages){
   if(msg.direction!=="in")continue;
   const origin=msg.origin;
   if(!accountNumber||origin?.accountNumber!==accountNumber||origin?.instance!==instance||origin?.channel!==channel){unverifiedCount++;continue;}
   const at=Date.parse(msg.at);
   if(Number.isFinite(at)&&at<=limit)latest=Math.max(latest,at);
  }
 }
 return {lastInbound:Number.isFinite(latest)?new Date(latest).toISOString():null,unverifiedCount};
}
export function markDuplicateOwners(rows:WhatsAppIntegrationHealth[]){
 return rows.map(row=>row.accountNumber&&rows.filter(other=>other.accountNumber===row.accountNumber).length>1?{...row,accountNumber:undefined,conflict:true,lastInbound:null,queueChecked:false}:row);
}
export type MailIntegrationHealth={id:string;address:string;status:"verified"|"unavailable";lastInbound:string|null;checkedAt:string};
export function mailboxReceptionSignal(row:MailIntegrationHealth){
 if(row.status==="unavailable")return {tone:"warning",title:"Consulta IMAP indisponível",detail:"Não foi possível verificar a caixa. A causa não está confirmada."} as const;
 const last=Date.parse(row.lastInbound||""),now=Date.parse(row.checkedAt);
 if(!Number.isFinite(last)||!Number.isFinite(now)||last>now||now-last>=86400000)return {tone:"warning",title:"Sem entrada recente na amostra",detail:"A caixa abriu em modo leitura. Ausência de mensagens não comprova falha."} as const;
 return {tone:"info",title:"Entrada recente encontrada",detail:"A caixa abriu em modo leitura. Não comprova todas as entregas."} as const;
}

export type MonitorCheckState="verified"|"restricted"|"timeout"|"unavailable"|"invalid_scope";
/** Status from this application's read-only request, distinct from provider or message delivery. */
export function monitorCheckState(httpStatus:number|null,validScope:boolean,timedOut=false):MonitorCheckState{
 if(timedOut)return "timeout";
 if(httpStatus===401||httpStatus===403)return "restricted";
 if(httpStatus===null||httpStatus<200||httpStatus>=300)return "unavailable";
 return validScope?"verified":"invalid_scope";
}
export function monitorCheckLabel(state:MonitorCheckState){
 switch(state){
  case "verified":return "Consulta concluída";
  case "restricted":return "Acesso não autorizado; confira a sessão e o perfil.";
  case "timeout":return "Tempo limite da consulta; não confirma falha do provedor.";
  case "invalid_scope":return "Empresa ou resposta não confirmada; dados descartados.";
  default:return "Consulta indisponível; causa ainda não confirmada.";
 }
}
