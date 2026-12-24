import type {EvolutionConfig} from "./proar-evolution.ts";
import {parseEvolutionInbound,parseEvolutionOutbound} from "./chatdesk-events.ts";
import type {ChatMessage} from "./chatdesk-local.ts";
const obj=(x:unknown):Record<string,unknown>=>x&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:{};
export const MAX_WHATSAPP_MEDIA=4*1024*1024;
export const legacyMediaPlaceholder="Mensagem sem texto. Consulte o anexo no WhatsApp.";
export function isRecoverableMedia(message:ChatMessage){
 return (message.direction==="in"||message.direction==="out")&&Boolean(message.mediaKind||message.text===legacyMediaPlaceholder);
}
async function jsonBounded(response:Response,limit:number){
 if(!response.ok||!response.body)throw new Error("Arquivo indisponível no WhatsApp.");
 const reader=response.body.getReader();let size=0;const chunks:Buffer[]=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw new Error("Arquivo acima do limite de visualização.");}chunks.push(Buffer.from(value));}}finally{reader.releaseLock();}
 return obj(JSON.parse(Buffer.concat(chunks).toString("utf8")));
}
const safeFileName=(value:unknown)=>typeof value==="string"?value.replace(/[\x00-\x1f\x7f/\\]/g,"_").slice(0,150)||"anexo":"anexo";
export async function findWhatsAppAttachment(config:EvolutionConfig,phone:string,message:ChatMessage,fetcher:typeof fetch=fetch){
 if(!isRecoverableMedia(message)||!/^\d{10,15}$/.test(phone))throw new Error("Arquivo indisponível.");
 const id=message.providerMessageId||message.id;
 if(!/^[A-Za-z0-9_-]{1,512}$/.test(id))throw new Error("Arquivo indisponível.");
 const request=async(path:string,body:unknown,limit:number)=>jsonBounded(await fetcher(new URL("chat/"+path+"/"+encodeURIComponent(config.instance),config.base.href.replace(/\/$/,"")+"/"),{method:"POST",headers:{apikey:config.key,"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(18000)}),limit);
 // Provider's media lookup uses ID + instance, not recipient. Verify a
 // unique exact record first, including direction, phone, timestamp and kind.
 const lookup=await request("findMessages",{where:{key:{id}},offset:2,page:1},512*1024);
 const page=obj(lookup.messages),records=page.records;
 if(page.total!==1||!Array.isArray(records)||records.length!==1)throw new Error("Origem do arquivo não confirmada.");
 const row=obj(records[0]),key=obj(row.key);
 const event={instance:config.instance,event:"MESSAGES_UPSERT",data:row};
 const parsed=(message.direction==="in"?parseEvolutionInbound:parseEvolutionOutbound)(event,config.instance)[0];
 if(!parsed||parsed.id!==id||parsed.phone!==phone||Math.abs(Date.parse(parsed.at)-Date.parse(message.at))>(message.direction==="out"&&message.providerMessageId&&message.id!==message.providerMessageId&&message.origin?.accountNumber?120000:1000)||!parsed.mediaKind||(message.mediaKind&&message.mediaKind!==parsed.mediaKind))throw new Error("Origem do arquivo não confirmada.");
 const media=await request("getBase64FromMediaMessage",{message:{key:{id,remoteJid:key.remoteJid,fromMe:key.fromMe}},convertToMp4:false},4*Math.ceil(MAX_WHATSAPP_MEDIA/3)+16384);
 const payloadKey=obj(media.key);
 if((payloadKey.id&&payloadKey.id!==id)||(payloadKey.remoteJid&&payloadKey.remoteJid!==key.remoteJid)||(typeof payloadKey.fromMe==="boolean"&&payloadKey.fromMe!==key.fromMe))throw new Error("Origem do arquivo não confirmada.");
 const raw=media.base64;if(typeof raw!=="string"||raw.length>4*Math.ceil(MAX_WHATSAPP_MEDIA/3)||raw.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(raw))throw new Error("Arquivo indisponível ou acima do limite.");
 const bytes=Buffer.from(raw,"base64");if(!bytes.length||bytes.length>MAX_WHATSAPP_MEDIA||bytes.toString("base64")!==raw)throw new Error("Arquivo indisponível ou acima do limite.");
 const mime=typeof media.mimetype==="string"?media.mimetype.split(";")[0].trim().toLowerCase():"";
 // Only render a narrow safe MIME list. Other documents are downloads,
 // never executable HTML/SVG served inline on the tenant origin.
 const allowed=parsed.mediaKind==="foto"?["image/jpeg","image/png","image/webp","image/gif"]:parsed.mediaKind==="áudio"?["audio/ogg","audio/mpeg","audio/mp4","audio/wav","audio/webm"]:parsed.mediaKind==="vídeo"?["video/mp4","video/webm"]:[];
 return {bytes,mime:allowed.includes(mime)?mime:"application/octet-stream",filename:safeFileName(media.fileName||parsed.mediaFileName),kind:parsed.mediaKind};
}
/** Read the provider's saved conversation, without replaying webhook or
 * triggering an automated reply. Direct phone only; ambiguous LID excluded. */
export async function readWhatsAppHistory(config:EvolutionConfig,phone:string,page:number,fetcher:typeof fetch=fetch){
 if(!/^[1-9]\d{9,14}$/.test(phone)||!Number.isInteger(page)||page<1||page>1000)throw new Error("Consulta inválida.");
 const url=new URL("chat/findMessages/"+encodeURIComponent(config.instance),config.base.href.replace(/\/$/,"")+"/");
 const result=await jsonBounded(await fetcher(url,{method:"POST",headers:{apikey:config.key,"Content-Type":"application/json"},body:JSON.stringify({where:{key:{remoteJid:phone+"@s.whatsapp.net"}},offset:30,page}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)}),2*1024*1024);
 const data=obj(result.messages);if(!Array.isArray(data.records)||data.currentPage!==page||!Number.isInteger(data.pages)||data.records.length>30)throw new Error("Histórico indisponível.");
 const seen=new Set<string>();
 const items=data.records.flatMap(row=>{
  const event={instance:config.instance,event:"MESSAGES_UPSERT",data:row},inbound=parseEvolutionInbound(event,config.instance)[0],outbound=parseEvolutionOutbound(event,config.instance)[0],parsed=inbound||outbound;
  if(!parsed||parsed.phone!==phone)return [];
  const direction=inbound?"in" as const:"out" as const,unique=direction+":"+parsed.id;
  if(seen.has(unique))return [];seen.add(unique);
  return [{id:parsed.id,direction,text:parsed.text,at:parsed.at,mediaKind:parsed.mediaKind,mediaFileName:parsed.mediaFileName}];
 }).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
 return {items,hasMore:page<Number(data.pages)};
}
export type VerifiedWhatsAppQuote={key:{id:string;remoteJid:string;fromMe:boolean};message:{conversation:string}|{extendedTextMessage:{text:string}}};
/** Only quote an exact provider record in the same private conversation.
 * Never fabricate a quotation or replay a media/view-once payload. */
export async function findWhatsAppTextQuote(config:EvolutionConfig,phone:string,message:ChatMessage,fetcher:typeof fetch=fetch):Promise<VerifiedWhatsAppQuote>{
 if(message.direction!=="in"&&message.direction!=="out")throw new Error("Selecione uma mensagem do WhatsApp.");
 const id=message.providerMessageId||message.id;
 if(!/^[A-Za-z0-9_-]{1,512}$/.test(id)||!/^[1-9]\d{9,14}$/.test(phone)||message.mediaKind)throw new Error("Somente mensagens de texto podem ser citadas nesta versão.");
 const response=await jsonBounded(await fetcher(new URL("chat/findMessages/"+encodeURIComponent(config.instance),config.base.href.replace(/\/$/,"")+"/"),{method:"POST",headers:{apikey:config.key,"Content-Type":"application/json"},body:JSON.stringify({where:{key:{id}},offset:2,page:1}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)}),512*1024);
 const page=obj(response.messages);
 if(page.total!==1||!Array.isArray(page.records)||page.records.length!==1)throw new Error("Mensagem original não localizada com segurança.");
 const row=obj(page.records[0]),key=obj(row.key);
 const event={instance:config.instance,event:"MESSAGES_UPSERT",data:row};
 const parsed=(message.direction==="in"?parseEvolutionInbound:parseEvolutionOutbound)(event,config.instance)[0];
 if(!parsed||parsed.id!==id||parsed.phone!==phone||key.remoteJid!==phone+"@s.whatsapp.net"||parsed.mediaKind||Math.abs(Date.parse(parsed.at)-Date.parse(message.at))>(message.direction==="out"&&message.origin?.accountNumber&&message.providerMessageId?120000:1000))throw new Error("Mensagem original não pertence a esta conversa.");
 const original=obj(row.message),extended=obj(original.extendedTextMessage);
 // Preserve the exact visible provider text, not the local signature, and
 // only quote text types the provider can verify without fetching media.
 const text=typeof original.conversation==="string"?{conversation:original.conversation}:typeof extended.text==="string"?{extendedTextMessage:{text:extended.text}}:null;
 if(!text||parsed.text==="Mensagem sem texto. Consulte o anexo no WhatsApp.")throw new Error("Formato de citação não suportado.");
 return {key:{id,remoteJid:phone+"@s.whatsapp.net",fromMe:message.direction==="out"},message:text};
}

/** Read-only evidence for a legacy inbound message that was mistakenly filed
 * under a group participant's phone. Never infer the original owning account
 * from an instance that might have been re-paired. */
export async function findLegacyGroupEvidence(config:EvolutionConfig,phone:string,message:ChatMessage,fetcher:typeof fetch=fetch){
 if(message.direction!=="in"||message.origin?.accountNumber||!/^[1-9]\d{9,14}$/.test(phone))return null;
 const id=message.providerMessageId||message.id;if(!/^[A-Za-z0-9_-]{1,512}$/.test(id))return null;
 const res=await jsonBounded(await fetcher(new URL("chat/findMessages/"+encodeURIComponent(config.instance),config.base.href.replace(/\/$/,"")+"/"),{method:"POST",headers:{apikey:config.key,"Content-Type":"application/json"},body:JSON.stringify({where:{key:{id}},offset:2,page:1}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(7000)}),512*1024);
 const page=obj(res.messages);if(page.total!==1||!Array.isArray(page.records)||page.records.length!==1)return null;
 const row=obj(page.records[0]),key=obj(row.key);
 const group=[key.remoteJid,row.remoteJid,key.remoteJidAlt,row.remoteJidAlt,key.groupJid,row.groupJid].find((value):value is string=>typeof value==="string"&&/^\d{5,25}(?:-\d{5,15})?@g\.us$/.test(value));
 if(!group||key.id!==id||key.fromMe!==false)return null;
 const holder=phone+"@s.whatsapp.net",participants=[key.participant,key.participantAlt,key.participantPn,row.participant,row.participantAlt,row.participantPn,key.senderPn,row.senderPn];
 if(!participants.includes(holder))return null;
 const timestamp=Number(row.messageTimestamp),ms=timestamp>1000000000000?timestamp:timestamp*1000;
 if(!Number.isFinite(ms)||Math.abs(ms-Date.parse(message.at))>1000)return null;
 return {id,groupId:group};
}
