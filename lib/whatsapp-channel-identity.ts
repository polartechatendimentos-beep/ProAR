import {createHash} from "node:crypto";
export const additionalWhatsAppChannels=["2","3","4"] as const;
export type AdditionalWhatsAppChannel=typeof additionalWhatsAppChannels[number];
export function additionalChannel(value:unknown):AdditionalWhatsAppChannel{
  if(typeof value!=="string"||!additionalWhatsAppChannels.includes(value as AdditionalWhatsAppChannel))throw new Error("Canal de WhatsApp inválido.");
  return value as AdditionalWhatsAppChannel;
}
export function additionalChannelScope(companyId:string,channel:AdditionalWhatsAppChannel){
  if(!companyId)throw new Error("Empresa inválida.");
  return "proar-whatsapp-channel:v1:"+createHash("sha256").update(JSON.stringify([companyId,additionalChannel(channel)])).digest("hex");
}
export function channelChatPrefix(companyId:string,channel:AdditionalWhatsAppChannel){
  return "chatdesk-channel:"+additionalChannelScope(companyId,channel).split(":").at(-1)+":";
}
