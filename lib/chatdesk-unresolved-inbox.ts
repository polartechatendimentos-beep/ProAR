import {createHash} from "node:crypto";
import {chatDb} from "./chatdesk-store";
import {databaseFetch} from "./supabase-rest";
import {tenantHeaders} from "./tenant-rest";
import type {UnresolvedEvolutionMessage} from "./chatdesk-events";
import type {InboxWhatsAppChannel} from "./whatsapp-multi-inbox";

export function unresolvedMessagePrefix(companyId:string,channel:InboxWhatsAppChannel){
 return "chatdesk-unresolved:"+createHash("sha256").update(JSON.stringify([companyId,channel])).digest("hex")+":";
}
export function unresolvedMessageKey(companyId:string,channel:InboxWhatsAppChannel,instance:string,message:Pick<UnresolvedEvolutionMessage,"id"|"direction"|"remote"|"accountNumber">){
 return unresolvedMessagePrefix(companyId,channel)+createHash("sha256").update(JSON.stringify([instance,message.id,message.direction,message.remote,message.accountNumber||""])).digest("hex");
}
export async function preserveUnresolvedMessages(companyId:string,channel:InboxWhatsAppChannel,instance:string,messages:UnresolvedEvolutionMessage[]){
 if(!messages.length)return;
 const db=await chatDb(companyId);
 const recordedAt=new Date().toISOString();
 const rows=messages.map(message=>({id:unresolvedMessageKey(companyId,channel,instance,message),payload:{kind:"whatsapp-unresolved",companyId,channel,instance,revision:1,recordedAt,message},updated_at:recordedAt}));
 const response=await databaseFetch(`${db.url}/rest/v1/proar_state?on_conflict=id`,{method:"POST",headers:{...tenantHeaders(db.key),"Content-Type":"application/json",Prefer:"resolution=ignore-duplicates,return=minimal"},body:JSON.stringify(rows)});
 if(!response.ok)throw new Error("Não foi possível guardar mensagens sem vínculo confirmado.");
}

/** Admin-only summaries request identifiers only; never expose ambiguous message content. */
export async function unresolvedMessageSummary(companyId:string,channel:InboxWhatsAppChannel){
 const db=await chatDb(companyId);
 const prefix=unresolvedMessagePrefix(companyId,channel);
 const response=await databaseFetch(`${db.url}/rest/v1/proar_state?select=id&id=like.${encodeURIComponent(prefix)}*&limit=101`,{headers:tenantHeaders(db.key),cache:"no-store"});
 if(!response.ok)throw new Error("Consulta de mensagens em revisão indisponível.");
 const rows=await response.json() as {id:string}[];
 if(!Array.isArray(rows)||rows.some(row=>typeof row.id!=="string"||!row.id.startsWith(prefix)))throw new Error("Resultado de revisão inválido.");
 return {count:Math.min(rows.length,100),partial:rows.length>100};
}
