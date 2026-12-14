import type {AdditionalWhatsAppChannel} from "./whatsapp-channel-identity";
import type {ChatSector} from "./chatdesk-local";
export const channelDepartments=["Geral","Comercial","Financeiro","Técnico","PMOC"] as const;
export type ChannelProfile={channelId:AdditionalWhatsAppChannel;name:string;department:ChatSector;revision:number};
export function defaultChannelProfile(channelId:AdditionalWhatsAppChannel):ChannelProfile{
  return {channelId,name:"WhatsApp "+channelId,department:"Geral",revision:0};
}
export function validateChannelProfile(value:unknown,channelId:AdditionalWhatsAppChannel):ChannelProfile{
  if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Configuração inválida.");
  const row=value as Record<string,unknown>;
  const name=typeof row.name==="string"?row.name.trim().replace(/\s+/g," "):"";
  if(name.length<2||name.length>60||/[\u0000-\u001f\u007f]/.test(name))throw new Error("Informe um nome de 2 a 60 caracteres.");
  if(!channelDepartments.includes(row.department as ChatSector))throw new Error("Selecione um departamento válido.");
  if(typeof row.revision!=="number"||!Number.isSafeInteger(row.revision)||row.revision<0)throw new Error("Revisão inválida.");
  return {channelId,name,department:row.department as ChatSector,revision:row.revision};
}
