import type {ChatMessage} from "./chatdesk-local.ts";
import type {EvolutionConfig} from "./proar-evolution.ts";

const record=(value:unknown):Record<string,unknown>=>value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};
const plain=(value:unknown,limit:number)=>typeof value==="string"?value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,"").trim().slice(0,limit):"";
export const whatsAppGroup=/^\d{5,25}(?:-\d{5,15})?@g\.us$/;
export const whatsAppPhone=/^[1-9]\d{9,14}$/;
export const whatsAppMessageId=/^[a-zA-Z0-9_-]{1,180}$/;
const jidPhone=/^[1-9]\d{9,14}@s\.whatsapp\.net$/;
const jidLid=/^\d{5,25}@lid$/;
const pageSize=30;
const maxPage=10000;
export const whatsAppHistoryPage=(page:unknown)=>typeof page==="string"&&/^[1-9]\d{0,4}$/.test(page)&&Number(page)<=maxPage?Number(page):null;
const kinds={imageMessage:"foto",stickerMessage:"foto",audioMessage:"áudio",videoMessage:"vídeo",ptvMessage:"vídeo",documentMessage:"documento"} as const;
const label={foto:"Foto",vídeo:"Vídeo",áudio:"Áudio",documento:"Documento"} as const;
type Key={id:string;remoteJid:string;fromMe:boolean;participant?:string};
type Entry={message:ChatMessage;key:Key;size?:number};
type HistoryResult={messages:ChatMessage[];nextPage:number|null;snapshot:number};
export class WhatsAppHistoryError extends Error {
 readonly status:number;
 constructor(message:string,status:number){super(message);this.status=status;}
}
const unavailable=()=>new WhatsAppHistoryError("Não foi possível consultar o histórico do WhatsApp agora. As mensagens já registradas continuam disponíveis.",502);

function content(source:unknown) {
 let msg=record(source);
 for(let i=0;i<4;i++){
  if(Object.keys(msg).some(key=>key.startsWith("viewOnceMessage")||key==="ephemeralMessage")||msg.protocolMessage)return null;
  if(msg.documentWithCaptionMessage){msg=record(record(msg.documentWithCaptionMessage).message);continue;}
  return msg;
 }
 return null;
}
export function historyEntry(value:unknown,jid:string):Entry|null {
 const row=record(value),key=record(row.key);
 const {id,remoteJid,fromMe}=key;
 if(!(jidPhone.test(jid)||whatsAppGroup.test(jid))||typeof id!=="string"||!whatsAppMessageId.test(id)||typeof remoteJid!=="string"||typeof fromMe!=="boolean")return null;
 if(remoteJid!==jid&&!(jidPhone.test(jid)&&jidLid.test(remoteJid)&&key.remoteJidAlt===jid))return null;
 const rawTime=row.messageTimestamp;
 const stamp=typeof rawTime==="number"?rawTime:typeof rawTime==="string"&&/^\d{9,13}$/.test(rawTime)?Number(rawTime):Number.NaN;
 const ms=stamp<10_000_000_000?stamp*1000:stamp;
 if(!Number.isSafeInteger(ms)||ms<1230768000000||ms>Date.now()+86400000)return null;
 const msg=content(row.message);
 if(!msg)return null;
 const media=Object.entries(kinds).find(([name])=>Object.keys(record(msg[name])).length);
 const kind=media?.[1], file=record(media&&msg[media[0]]);
 const extended=record(msg.extendedTextMessage);
 if(file.viewOnce===true||extended.viewOnce===true||Object.values(msg).some(part=>Number(record(record(part).contextInfo).expiration)>0))return null;
 const text=plain(msg.conversation,6000)||plain(extended.text,6000)||plain(file.caption,6000)||(kind?label[kind]:"");
 if(!text)return null;
 const filename=plain(file.fileName??file.filename,120).replace(/[\\/\p{C}]/gu,"");
 const reply=record(extended.contextInfo).stanzaId??record(file.contextInfo).stanzaId;
 const byteSize=typeof file.fileLength==="number"||typeof file.fileLength==="string"?Number(file.fileLength):undefined;
 return {key:{id,remoteJid,fromMe,...(typeof key.participant==="string"&&/^[0-9]{5,25}(?::\d{1,4})?@(?:s\.whatsapp\.net|lid)$/.test(key.participant)?{participant:key.participant}:{})},
  message:{id,direction:fromMe?"out":"in",text,at:new Date(ms).toISOString(),providerMessageId:id,
   ...(fromMe?{actor:"Equipe"}:whatsAppGroup.test(jid)?{actor:plain(row.pushName,90)||"Participante"}:{}),
   ...(kind?{mediaKind:kind,...(filename?{mediaFileName:filename}:{})}:{}),
   ...(typeof reply==="string"&&whatsAppMessageId.test(reply)?{replyToId:reply}:{})},
  ...(Number.isSafeInteger(byteSize)&&byteSize!>0?{size:byteSize}:{})};
}

async function privateProvider(config:EvolutionConfig,path:"chat/findMessages"|"chat/getBase64FromMediaMessage",body:unknown,limit:number,request:typeof fetch) {
 if(config.base.protocol!=="https:"||config.base.username||config.base.password||config.base.search||config.base.hash||
    !/^[a-zA-Z0-9_-]{1,120}$/.test(config.instance)||!config.key)throw unavailable();
 const url=new URL(path+"/"+encodeURIComponent(config.instance),config.base.href.replace(/\/?$/,"/"));
 const response=await request(url,{method:"POST",headers:{apikey:config.key,"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(16000)});
 if(!response.ok||!response.body){await response.body?.cancel().catch(()=>{});throw unavailable();}
 const tooLarge=()=>path==="chat/getBase64FromMediaMessage"?new WhatsAppHistoryError("Este arquivo excede o limite da Central. Abra no WhatsApp.",413):unavailable();
 if(Number(response.headers.get("content-length"))>limit){await response.body.cancel().catch(()=>{});throw tooLarge();}
 const reader=response.body.getReader(),parts:Buffer[]=[];let total=0;
 try{
  for(;;){
   const {value,done}=await reader.read();if(done)break;
   total+=value.byteLength;if(total>limit){await reader.cancel().catch(()=>{});throw tooLarge();}
   parts.push(Buffer.from(value));
  }
 }finally{reader.releaseLock();}
 try{return record(JSON.parse(Buffer.concat(parts,total).toString("utf8")));}catch{throw unavailable();}
}

function findBody(jid:string,page:number,alt:boolean,opts:{id?:string;snapshot?:number}={}){
 return {where:{key:{[alt?"remoteJidAlt":"remoteJid"]:jid,...(opts.id?{id:opts.id}:{})},
  ...(opts.snapshot?{messageTimestamp:{gte:"2009-01-01T00:00:00.000Z",lte:new Date(opts.snapshot*1000).toISOString()}}:{})},page,offset:opts.id?6:pageSize};
}
function rows(value:Record<string,unknown>){
 const envelope=record(value.messages);
 if(!Array.isArray(envelope.records))throw unavailable();
 return {envelope,items:envelope.records as unknown[]};
}
export async function readWhatsAppHistory(config:EvolutionConfig,jid:string,page:number,snapshot:number,source:"principal"|"alternativo",request:typeof fetch=fetch):Promise<HistoryResult>{
 const {envelope,items}=rows(await privateProvider(config,"chat/findMessages",findBody(jid,page,source==="alternativo",{snapshot}),8_000_000,request));
 if(typeof envelope.currentPage==="number"&&envelope.currentPage!==page)throw unavailable();
 const limited=items.slice(0,pageSize),eligible=(row:unknown)=>source==="principal"||jidLid.test(String(record(record(row).key).remoteJid||""));
 const verified=limited.flatMap(row=>eligible(row)?historyEntry(row,jid)?.message??[]:[]);
 // If a provider version ignores the alternate JID filter, matched IDs never leave this process.
 const crossThread=limited.some(row=>{const key=record(record(row).key);return !eligible(row)||(key.remoteJid!==jid&&!(jidPhone.test(jid)&&jidLid.test(String(key.remoteJid||""))&&key.remoteJidAlt===jid));});
 const more=!crossThread&&limited.length>0&&(typeof envelope.pages==="number"&&Number.isSafeInteger(envelope.pages)?page<envelope.pages:limited.length===pageSize);
 return {messages:verified,nextPage:more&&page<maxPage?page+1:null,snapshot};
}

const mib=1024*1024;
export const maxWhatsAppFile=12*mib;
const mp4=(b:Buffer)=>b.toString("ascii",4,8)==="ftyp";
const webm=(b:Buffer)=>b.readUInt32BE(0)===0x1a45dfa3;
const formats:Record<string,{kind:NonNullable<ChatMessage["mediaKind"]>;ext:string;test:(b:Buffer)=>boolean}>={
 "image/jpeg":{kind:"foto",ext:"jpg",test:b=>b[0]===255&&b[1]===216&&b[2]===255},
 "image/png":{kind:"foto",ext:"png",test:b=>b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))},
 "image/webp":{kind:"foto",ext:"webp",test:b=>b.toString("ascii",0,4)==="RIFF"&&b.toString("ascii",8,12)==="WEBP"},
 "image/gif":{kind:"foto",ext:"gif",test:b=>/^GIF8[79]a$/.test(b.toString("ascii",0,6))},
 "audio/ogg":{kind:"áudio",ext:"ogg",test:b=>b.toString("ascii",0,4)==="OggS"},
 "audio/mpeg":{kind:"áudio",ext:"mp3",test:b=>b.toString("ascii",0,3)==="ID3"||b[0]===255&&(b[1]&224)===224},
 "audio/wav":{kind:"áudio",ext:"wav",test:b=>b.toString("ascii",0,4)==="RIFF"&&b.toString("ascii",8,12)==="WAVE"},
 "audio/mp4":{kind:"áudio",ext:"m4a",test:mp4},
 "audio/webm":{kind:"áudio",ext:"webm",test:webm},
 "video/mp4":{kind:"vídeo",ext:"mp4",test:mp4},
 "video/webm":{kind:"vídeo",ext:"webm",test:webm},
 "application/pdf":{kind:"documento",ext:"pdf",test:b=>b.toString("ascii",0,5)==="%PDF-"},
};
export async function readWhatsAppHistoryFile(config:EvolutionConfig,jid:string,id:string,direction:"in"|"out",request:typeof fetch=fetch){
 let entry:Entry|undefined;
 for(const alt of jidPhone.test(jid)?[false,true]:[false]){
  const result=rows(await privateProvider(config,"chat/findMessages",findBody(jid,1,alt,{id}),4_000_000,request));
  const match=result.items.slice(0,6).flatMap(row=>historyEntry(row,jid)??[]).filter(row=>row.key.id===id&&row.message.direction===direction&&row.message.mediaKind);
  if(match.length>1)throw new WhatsAppHistoryError("O arquivo não pôde ser vinculado com segurança à mensagem.",409);
  if(match.length===1){entry=match[0];break;}
 }
 if(!entry)throw new WhatsAppHistoryError("O arquivo não está mais disponível nesta conversa. Confira no WhatsApp.",404);
 const max=entry.message.mediaKind==="vídeo"?maxWhatsAppFile:4_000_000;
 if((entry.size||0)>max)throw new WhatsAppHistoryError("Este arquivo excede o limite da Central. Abra no WhatsApp.",413);
 const max64=Math.ceil(max/3)*4;
 let result:Record<string,unknown>;
 try{result=await privateProvider(config,"chat/getBase64FromMediaMessage",{message:{key:entry.key},convertToMp4:false},max64+32_768,request);}
 catch(error){if(error instanceof WhatsAppHistoryError&&error.status===413)throw error;throw new WhatsAppHistoryError("Não foi possível recuperar o arquivo. Ele pode estar indisponível no WhatsApp.",502);}
 const returned=record(result.key);
 const raw=result.base64;
 const mime=plain(result.mimetype,120).split(";",1)[0].trim().toLowerCase();
 const format=Object.hasOwn(formats,mime)?formats[mime]:null;
 if((returned.id!==undefined&&returned.id!==id)||(returned.remoteJid!==undefined&&returned.remoteJid!==entry.key.remoteJid)||
    (returned.fromMe!==undefined&&returned.fromMe!==entry.key.fromMe)||(result.messageId!==undefined&&result.messageId!==id)||
    !format||format.kind!==entry.message.mediaKind||typeof raw!=="string"||raw.length>max64||raw.length%4||!/^[a-zA-Z0-9+/]+={0,2}$/.test(raw)){
  throw new WhatsAppHistoryError("Formato não compatível ou arquivo não confirmado. Abra no WhatsApp.",415);
 }
 const bytes=Buffer.from(raw,"base64");
 if(bytes.length<12||bytes.length>max||bytes.toString("base64")!==raw||!format.test(bytes))throw new WhatsAppHistoryError("Não foi possível abrir este arquivo com segurança.",415);
 const original=(entry.message.mediaFileName||label[format.kind]).replace(/\.[a-z0-9]{1,8}$/i,"").replace(/[^a-zA-Z0-9_.-]/g,"-").slice(0,70)||"anexo";
 return {bytes,mime,filename:original+"."+format.ext};
}
