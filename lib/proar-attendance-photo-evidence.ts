import type {ChatConversation,ChatMessage} from "./chatdesk-local.ts";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";
export const labelFields=["brand","model","equipmentType","capacityBtus","serialNumber","voltage","frequency","current","power","refrigerant","refrigerantCharge","manufactureDate","manufacturerCode"] as const;
export type LabelFields=Partial<Record<typeof labelFields[number],string>>;
export type LabelReading={kind:"label"|"display"|"other"|"unreadable";fields:LabelFields;displayCode?:string};
export type PhotoEvidence={companyId:string;phone:string;sourceId:string;origin:WhatsAppOrigin;at:string;reading:LabelReading;provider:string;status:"review_required"};
export type ReviewedPhotoEvidence=Omit<PhotoEvidence,"status">&{status:"reviewed";reviewedAt:string;reviewedBy:string};
type Photo={bytes:Uint8Array;mime:string;kind:string};
type Input={companyId:string;chat:ChatConversation;messageId:string;origin:WhatsAppOrigin;enabled:boolean;authorized:boolean;now:number};
type Dependencies={verifyOrigin:(companyId:string,origin:WhatsAppOrigin)=>Promise<boolean>;readAttachment:(chat:ChatConversation,message:ChatMessage)=>Promise<Photo>;readLabel:(data:Photo)=>Promise<unknown>;provider:string};
const same=(a:WhatsAppOrigin|undefined,b:WhatsAppOrigin)=>Boolean(a?.accountNumber&&a.accountNumber===b.accountNumber&&a.channel===b.channel&&a.instance===b.instance);
const hidden=(m:ChatMessage)=>Boolean(m.hiddenLocally||m.editedAt||m.remoteAction?.action==="deleteEveryone"&&m.remoteAction.status==="accepted");
export function verifiedPhotoMessage(input:Input){
 const {chat,origin,now}=input;
 if(!input.enabled||!input.authorized||!input.companyId||chat.companyId!==input.companyId||(chat.channelId??"principal")!==origin.channel||!origin.accountNumber||!origin.instance||chat.optOut||chat.stage==="Concluído"||!Number.isFinite(now))return null;
 const matches=chat.messages.filter(m=>m.id===input.messageId);
 if(matches.length!==1)return null;
 const m=matches[0],at=Date.parse(m.at);
 return m.direction==="in"&&m.mediaKind==="foto"&&!hidden(m)&&same(m.origin,origin)&&Number.isFinite(at)&&at<=now&&now-at<=24*3600000?m:null;
}
/** Restrict a provider photo to bounded JPEG/PNG/WebP with recognizable file
 * signatures. Stickers, SVG, data URLs and arbitrary documents are not labels. */
export function validLabelPhoto(data:Photo){
 const b=data.bytes;
 if(data.kind!=="foto"||!(b instanceof Uint8Array)||b.length<12||b.length>4*1024*1024)return false;
 if(data.mime==="image/jpeg")return b[0]===255&&b[1]===216&&b[2]===255;
 if(data.mime==="image/png")return [137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v);
 if(data.mime==="image/webp")return String.fromCharCode(...b.slice(0,4))==="RIFF"&&String.fromCharCode(...b.slice(8,12))==="WEBP";
 return false;
}
const explicitField=(v:unknown):string|undefined=>{
 if(typeof v!=="string")return undefined;
 const t=v.normalize("NFC").trim();
 return t&&t.length<=120&&!/[\u0000-\u001f\u007f<>]/.test(t)&&! /^(?:n\/?a|não informado|nao informado|ileg[ií]vel|desconhecido|incerto|null|unknown|unreadable|\?+)$/i.test(t)?t:undefined;
};
/** Never infer a model from the brand or a diagnostic code from appearance.
 * Preserve literal fields, leave illegible data absent. JSON from the model
 * is untrusted and remains an explicitly marked draft. */
export function validateLabelReading(value:unknown):LabelReading|null{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const raw=value as Record<string,unknown>,kind=raw.kind;
 if(kind!=="label"&&kind!=="display"&&kind!=="other"&&kind!=="unreadable")return null;
 if(kind==="other"||kind==="unreadable")return {kind,fields:{}};
 if(!raw.fields||typeof raw.fields!=="object"||Array.isArray(raw.fields))return null;
 const source=raw.fields as Record<string,unknown>,fields:LabelFields={};
 if(kind==="label"){
  for(const key of labelFields){
   const v=explicitField(source[key]);if(!v)continue;
   if(key==="capacityBtus"&&!/^[0-9]{3,7}$/.test(v))continue;
   fields[key]=v;
  }
  return Object.keys(fields).length?{kind,fields}:{kind:"unreadable",fields:{}};
 }
 const displayCode=explicitField(raw.displayCode);
 if(!displayCode||! /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,14}$/.test(displayCode))return {kind:"unreadable",fields:{}};
 return {kind,fields:{},displayCode};
}
export async function preparePhotoEvidence(input:Input,deps:Dependencies):Promise<PhotoEvidence|null>{
 const m=verifiedPhotoMessage(input);
 if(!m||!deps.provider.trim()||!await deps.verifyOrigin(input.companyId,input.origin))return null;
 const data=await deps.readAttachment(input.chat,m);
 if(!validLabelPhoto(data)||!await deps.verifyOrigin(input.companyId,input.origin))return null;
 const reading=validateLabelReading(await deps.readLabel(data));if(!reading)return null;
 return {companyId:input.companyId,phone:input.chat.phone,sourceId:m.id,origin:{...input.origin},at:m.at,reading,provider:deps.provider.slice(0,60),status:"review_required"};
}
export function attachReviewedPhotoEvidence(chat:ChatConversation,draft:PhotoEvidence,reviewer:string,confirmed:unknown,now:number):ChatConversation|null{
 const m=chat.messages.find(row=>row.id===draft.sourceId),reading=validateLabelReading(confirmed);
 if(draft.status!=="review_required"||chat.companyId!==draft.companyId||chat.phone!==draft.phone||!m||m.photoEvidence||!reviewer.trim()||reviewer.length>120||!Number.isFinite(now)||m.direction!=="in"||m.mediaKind!=="foto"||hidden(m)||chat.optOut||chat.stage==="Concluído"||!same(m.origin,draft.origin)||(chat.channelId??"principal")!==draft.origin.channel||m.at!==draft.at||!reading)return null;
 return {...chat,updatedAt:new Date(now).toISOString(),messages:chat.messages.map(row=>row.id===m.id?{...row,photoEvidence:{...draft,reading,status:"reviewed",reviewedAt:new Date(now).toISOString(),reviewedBy:reviewer}}:row)};
}
/** Reviewed fields are suggestions only and do not establish model
 * compatibility, diagnosis, or an authorized ERP mutation. */
export function reviewedPhotoReading(chat:ChatConversation,messageId:string,origin:WhatsAppOrigin):LabelReading|null{
 const m=chat.messages.find(row=>row.id===messageId),e=m?.photoEvidence;
 if(!m||!e||e.status!=="reviewed"||e.companyId!==chat.companyId||e.phone!==chat.phone||e.sourceId!==m.id||e.at!==m.at||m.direction!=="in"||m.mediaKind!=="foto"||hidden(m)||!same(m.origin,origin)||!same(e.origin,origin)||!e.reviewedBy||!Number.isFinite(Date.parse(e.reviewedAt)))return null;
 return validateLabelReading(e.reading);
}
