import {processTechnicalCommand} from "./proar-technical-command";
import type {RelayEvent} from "./proar-technical-relay";
import {chatSettings,readChat} from "./chatdesk-store";
import {readTechnicalRelay,commitTechnicalRelay,reserveTechnicalRelayConversation} from "./proar-technical-relay-store";
import {requiredSecret} from "./security-env";
import {additionalChannel} from "./whatsapp-channel-identity";
import {evolutionConnection} from "./evolution-tenant";
import {extraEvolutionConfig} from "./evolution-extra-channel";
import {verifiedWhatsAppOrigin,type WhatsAppOrigin} from "./whatsapp-account-origin";
import {resolveVerifiedSender} from "./evolution-verified-sender";
/** Internal binding for a future authenticated provider webhook. Do not call
 * from a public form or an unverified customer message. Off by default.
 * This phase records the command only, never sends through WhatsApp. */
export async function processVerifiedTechnicalInbound(event:RelayEvent){
 if(process.env.PROAR_TECHNICAL_RELAY_ENABLED!=="true")return {status:"ignored" as const};
 const origin:WhatsAppOrigin={channel:event.origin.channel==="principal"?"principal":additionalChannel(event.origin.channel),instance:event.origin.instance,accountNumber:event.origin.accountNumber};
 return processTechnicalCommand(event,{
  enabled:true,secret:requiredSecret("PROAR_TENANT_MASTER_KEY"),settings:chatSettings,record:readTechnicalRelay,
  chat:(id,phone,channel)=>readChat(id,phone,channel==="principal"?undefined:channel),
  verify:async()=>Boolean(await resolveVerifiedSender(event.companyId,origin,async(id,channel)=>channel==="principal"?(await evolutionConnection(id))?.config??null:extraEvolutionConfig(id,channel),verifiedWhatsAppOrigin)),
  reserve:(record,staff,now)=>reserveTechnicalRelayConversation(record,origin,staff.phone,now),
  commit:commitTechnicalRelay
 });
}
