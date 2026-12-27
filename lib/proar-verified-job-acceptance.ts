import {createHash} from "node:crypto";
import {verifiedSenderSource} from "./evolution-verified-sender.ts";
import type {WhatsAppOrigin} from "./whatsapp-account-origin";
export type ExpectedVerifiedJob={companyId:string;sourceId:string;origin:WhatsAppOrigin;phone:string;text:string;reservedAt:string};
export function acceptedVerifiedJob(payload:unknown,expect:ExpectedVerifiedJob,now=Date.now()){
 if(!payload||typeof payload!=="object"||Array.isArray(payload)||!expect.origin.accountNumber)return null;
 const row=payload as Record<string,unknown>,source=verifiedSenderSource(expect.sourceId,expect.origin),fingerprint=createHash("sha256").update(JSON.stringify({to:expect.phone,text:expect.text})).digest("hex"),created=Date.parse(String(row.createdAt??"")),reserved=Date.parse(expect.reservedAt);
 if(row.companyId!==expect.companyId||row.sourceId!==source||row.fingerprint!==fingerprint||row.recipient!=="••••"+expect.phone.slice(-4)||row.status!=="accepted"||typeof row.providerMessageId!=="string"||!row.providerMessageId.trim()||row.providerMessageId.length>512||!Number.isFinite(created)||!Number.isFinite(reserved)||created<reserved||created>reserved+10*60_000||created>now)return null;
 return row.providerMessageId;
}
