import type {AdditionalWhatsAppChannel} from "./whatsapp-channel-identity";
import type {ChatSector} from "./chatdesk-local";
export const channelDepartments=["Geral","Comercial","Financeiro","Técnico","PMOC"] as const;
export type ChannelProfile={channelId:AdditionalWhatsAppChannel;name:string;department:ChatSector;revision:number;assistantPilot?:{accountNumber:string;instance:string;activatedAt:string}};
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
  const p=row.assistantPilot as Record<string,unknown>|undefined;
  const pilot=p&&typeof p.accountNumber==="string"&&/^[1-9]\d{9,14}$/.test(p.accountNumber)&&typeof p.instance==="string"&&p.instance.length>0&&p.instance.length<=200&&typeof p.activatedAt==="string"&&Number.isFinite(Date.parse(p.activatedAt))?{accountNumber:p.accountNumber,instance:p.instance,activatedAt:p.activatedAt}:undefined;
  return {channelId,name,department:row.department as ChatSector,revision:row.revision,...(pilot?{assistantPilot:pilot}:{})};
}

/** Pilot authorization is bound to a physical account, not display labels.
 * Never trust an activation timestamp posted by a browser. */
export function pinnedChannelPilot(profile:ChannelProfile,origin:{channel:string;accountNumber?:string;instance:string},settings:{botEnabled:boolean;botActivatedAt?:string;botTestPhone?:string},phone:string,at:string,enabled:boolean,now=Date.now()){
 const p=profile.assistantPilot,t=Date.parse(at),activation=Date.parse(p?.activatedAt||""),global=Date.parse(settings.botActivatedAt||"");
 return Boolean(enabled&&p&&profile.channelId===origin.channel&&p.accountNumber===origin.accountNumber&&p.instance===origin.instance&&settings.botEnabled&&settings.botTestPhone===phone&&/^[1-9]\d{9,14}$/.test(phone)&&Number.isFinite(t)&&t>Math.max(activation,global)&&t<=now+10000&&now-t<=5*60_000);
}
