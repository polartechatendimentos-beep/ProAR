import {createHash,createHmac} from "node:crypto";
import {chatDb,chatSettings,changeChat} from "./chatdesk-store";
import {claimTechnicalChat,technicalChatOwnerKey} from "./proar-technical-chat-owner";
import {activeTechnicalChatOwner} from "./proar-technical-chat-owner-state";
import {additionalChannel} from "./whatsapp-channel-identity";
import {databaseFetch} from "./supabase-rest";
import {tenantHeaders} from "./tenant-rest";
import {commitJsonState} from "./state-commit";
import {requiredSecret} from "./security-env";
import {technicalHandoffTargets} from "./proar-technical-recipients";
import type {ChatConversation,LocalChatSettings} from "./chatdesk-local.ts";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";
import {acceptedTechnicalRelayState} from "./proar-technical-dispatch-history";
import type {RelayCase} from "./proar-technical-relay";
export type RelayRecord={companyId:string;reference:string;botId:string;createdAt:number;revision:number;state:RelayCase};
const validRef=(v:unknown):v is string=>typeof v==="string"&&/^[A-F0-9]{12}$/.test(v);
const validPhone=(v:unknown):v is string=>typeof v==="string"&&/^55\d{10,11}$/.test(v);
const sameConnection=(a:RelayCase["connection"],b:RelayCase["connection"])=>a.channel===b.channel&&a.accountNumber===b.accountNumber&&a.instance===b.instance;
export function relayRecordId(companyId:string,reference:string){
 if(!companyId||!validRef(reference))throw Error("Referência inválida.");
 return "technical-relay:"+createHash("sha256").update(JSON.stringify([companyId,reference])).digest("hex");
}
export function validateRelayRecord(value:unknown,companyId:string,reference:string):RelayRecord{
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Protocolo inválido.");
 const row=value as RelayRecord,c=row.state;
 if(row.companyId!==companyId||row.reference!==reference||!validRef(reference)||!row.botId?.startsWith("local:")||!Number.isSafeInteger(row.revision)||row.revision<1||!Number.isFinite(row.createdAt)||!c||c.companyId!==companyId||c.reference!==reference||!validPhone(c.customerPhone)||!c.connection||!["principal","2","3","4"].includes(c.connection.channel)||!validPhone(c.connection.accountNumber)||typeof c.connection.instance!=="string"||!c.connection.instance||!Array.isArray(c.recipientPhones)||!c.recipientPhones.length||c.recipientPhones.length>8||c.recipientPhones.some(p=>!validPhone(p)||p===c.customerPhone||p===c.connection.accountNumber)||new Set(c.recipientPhones).size!==c.recipientPhones.length||!Number.isFinite(c.expiresAt)||c.expiresAt<=row.createdAt||c.expiresAt>row.createdAt+8*3600000||!Array.isArray(c.processed)||c.processed.length>100||c.processed.some(id=>typeof id!=="string"||!id||id.length>160)||new Set(c.processed).size!==c.processed.length||c.ownerPhone!==undefined&&!c.recipientPhones.includes(c.ownerPhone))throw Error("Protocolo inconsistente.");
 const d=c.draft;
 if(d&&(!c.ownerPhone||typeof d.text!=="string"||!d.text.trim()||d.text.length>2000||!/^[A-F0-9]{10}$/.test(d.token)||!c.processed.includes(d.sourceEventId)||!Number.isFinite(d.expiresAt)||d.expiresAt>c.expiresAt))throw Error("Rascunho de protocolo inválido.");
 const last=c.lastDispatch;
 if(last&&(!/^[a-f0-9]{64}$/.test(last.requestId)||typeof last.providerMessageId!=="string"||!last.providerMessageId.trim()||!Number.isFinite(last.acceptedAt)))throw Error("Envio concluído inválido.");
 const p=c.pendingDispatch;
 if(p&&(!c.ownerPhone||c.draft||! /^[a-f0-9]{64}$/.test(p.requestId)||typeof p.text!=="string"||!p.text.trim()||p.text.length>2000||!c.processed.includes(p.sourceEventId)||!c.processed.includes(p.confirmationEventId)||p.sourceEventId===p.confirmationEventId||!Number.isFinite(p.expiresAt)||p.expiresAt>c.expiresAt))throw Error("Envio pendente de protocolo inválido.");
 return row;
}
/** Deterministic, opaque case reference. Not a credential: access also
 * requires the exact approved staff number, tenant, connection and live handoff. */
export function prepareRelayRecord(settings:LocalChatSettings,chat:ChatConversation,botId:string,origin:WhatsAppOrigin,secret:string,now=Date.now()):RelayRecord|null{
 const targets=technicalHandoffTargets(settings,chat,botId,origin);
 if(!targets.length||!origin.accountNumber||!secret)return null;
 const reference=createHmac("sha256",secret).update(JSON.stringify([settings.companyId,origin.channel,origin.instance,origin.accountNumber,chat.phone,botId])).digest("hex").slice(0,12).toUpperCase();
 const row:RelayRecord={companyId:settings.companyId,reference,botId,createdAt:now,revision:1,state:{companyId:settings.companyId,reference,connection:{channel:origin.channel,instance:origin.instance,accountNumber:origin.accountNumber},customerPhone:chat.phone,recipientPhones:targets.map(t=>t.phone),expiresAt:now+8*3600000,processed:[]}};
 return validateRelayRecord(row,settings.companyId,reference);
}
async function readFromDb(db:Awaited<ReturnType<typeof chatDb>>,companyId:string,reference:string){
 const id=relayRecordId(companyId,reference);
 const r=await databaseFetch(db.url+"/rest/v1/proar_state?select=payload&id=eq."+encodeURIComponent(id)+"&limit=1",{headers:tenantHeaders(db.key),cache:"no-store"});
 if(!r.ok)throw Error("Protocolo indisponível.");
 const rows=await r.json();if(!Array.isArray(rows))throw Error("Resposta de protocolo inválida.");
 return rows.length===0?null:rows.length===1?validateRelayRecord(rows[0]?.payload,companyId,reference):(()=>{throw Error("Protocolo duplicado.");})();
}
export async function readTechnicalRelay(companyId:string,reference:string){
 return readFromDb(await chatDb(companyId),companyId,reference);
}
function canonical(value:unknown):unknown{
 if(Array.isArray(value))return value.map(canonical);
 if(value&&typeof value==="object")return Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,canonical(v)]));
 return value;
}
const immutable=(a:RelayRecord,b:RelayRecord)=>a.companyId===b.companyId&&a.reference===b.reference&&a.botId===b.botId&&sameConnection(a.state.connection,b.state.connection)&&a.state.customerPhone===b.state.customerPhone&&JSON.stringify(a.state.recipientPhones)===JSON.stringify(b.state.recipientPhones);
/** Create only after an approved, durable handoff. Retrying never extends an existing case. */
export async function ensureTechnicalRelay(settings:LocalChatSettings,chat:ChatConversation,botId:string,origin:WhatsAppOrigin){
 const row=prepareRelayRecord(settings,chat,botId,origin,requiredSecret("PROAR_TENANT_MASTER_KEY"));if(!row)return null;
 const db=await chatDb(settings.companyId),prior=await readFromDb(db,row.companyId,row.reference);
 if(prior){if(!immutable(prior,row))throw Error("Referência já vinculada a outro atendimento.");return prior;}
 const result=await commitJsonState(databaseFetch,db.url,tenantHeaders(db.key),relayRecordId(row.companyId,row.reference),null,row as unknown as Record<string,unknown>);
 if(!result.ok){if(!result.conflict)throw Error("Não foi possível criar o protocolo.");const existing=await readFromDb(db,row.companyId,row.reference);if(existing&&immutable(existing,row))return existing;throw Error("Conflito de protocolo.");}
 const confirmed=validateRelayRecord(result.payload,row.companyId,row.reference);
 if(!immutable(confirmed,row)||confirmed.revision!==1)throw Error("Criação não confirmada.");return confirmed;
}
/** CAS control for a new planned command; no dispatch here. The caller must
 * additionally revalidate live chat ownership/permissions before any send. */
export async function commitTechnicalRelay(prior:RelayRecord,nextState:RelayCase){
 validateRelayRecord(prior,prior.companyId,prior.reference);
 const next=validateRelayRecord({...prior,revision:prior.revision+1,state:nextState},prior.companyId,prior.reference);
 if(prior.state.pendingDispatch||!immutable(prior,next)||next.state.expiresAt!==prior.state.expiresAt||prior.state.ownerPhone&&prior.state.ownerPhone!==next.state.ownerPhone||next.state.processed.length!==prior.state.processed.length+1||!prior.state.processed.every((id,i)=>id===next.state.processed[i]))throw Error("Mudança de protocolo não autorizada.");
 const db=await chatDb(prior.companyId),result=await commitJsonState(databaseFetch,db.url,tenantHeaders(db.key),relayRecordId(prior.companyId,prior.reference),prior as unknown as Record<string,unknown>,next as unknown as Record<string,unknown>);
 if(!result.ok)throw Error(result.conflict?"Outro responsável atualizou o protocolo. Confira antes de continuar.":"Não foi possível gravar o protocolo.");
 const confirmed=validateRelayRecord(result.payload,prior.companyId,prior.reference);
 if(!immutable(confirmed,next)||confirmed.revision!==next.revision||JSON.stringify(canonical(confirmed.state))!==JSON.stringify(canonical(next.state)))throw Error("Gravação do protocolo não confirmada.");
 return confirmed;
}

/** Reserve the actual conversation first; the Central shares the same CAS row.
 * A failed relay-record commit can be retried by the same staff owner only.
 * Callers must verify the live provider origin before invoking this operation.
 * Not yet wired to an inbound webhook or real dispatch. */
export async function reserveTechnicalRelayConversation(record:RelayRecord,origin:WhatsAppOrigin,staffPhone:string,now=Date.now()){
 validateRelayRecord(record,record.companyId,record.reference);
 const latest=await readTechnicalRelay(record.companyId,record.reference);
 if(!latest||latest.revision!==record.revision||!immutable(latest,record)||latest.state.expiresAt<=now)return false;
 const settings=await chatSettings(record.companyId),secret=requiredSecret("PROAR_TENANT_MASTER_KEY");
 const channel=origin.channel==="principal"?undefined:additionalChannel(origin.channel);
 let eligible=false;
 const outcome=await changeChat(record.companyId,record.state.customerPhone,current=>{
  const next=claimTechnicalChat(current,settings,latest,origin,staffPhone,secret,now);
  eligible=Boolean(next);
  return next&&next!==current?next:null;
 },channel);
 const owner=outcome.chat&&activeTechnicalChatOwner(outcome.chat,now);
 return Boolean(eligible&&owner&&owner.reference===record.reference&&owner.botId===record.botId&&owner.ownerKey===technicalChatOwnerKey(record.companyId,record.reference,staffPhone,secret));
}

export async function finalizeTechnicalRelayDispatch(prior:RelayRecord,chat:ChatConversation|null,providerMessageId:string,now=Date.now()){
 const state=acceptedTechnicalRelayState(prior,chat,providerMessageId,now);
 if(!state)return false;
 const next=validateRelayRecord({...prior,revision:prior.revision+1,state},prior.companyId,prior.reference);
 const db=await chatDb(prior.companyId),result=await commitJsonState(databaseFetch,db.url,tenantHeaders(db.key),relayRecordId(prior.companyId,prior.reference),prior as unknown as Record<string,unknown>,next as unknown as Record<string,unknown>);
 if(!result.ok)return false;
 const confirmed=validateRelayRecord(result.payload,prior.companyId,prior.reference);
 return immutable(confirmed,next)&&confirmed.revision===next.revision&&JSON.stringify(canonical(confirmed.state))===JSON.stringify(canonical(next.state));
}
