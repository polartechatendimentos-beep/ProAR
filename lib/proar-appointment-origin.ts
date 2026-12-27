import {createHash} from "node:crypto";
import {verifiedSenderSource} from "./evolution-verified-sender.ts";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";
const validNumber=(value:unknown):value is string=>typeof value==="string"&&/^[1-9]\d{9,14}$/.test(value);
export const appointmentRecipientFingerprint=(phone:string)=>createHash("sha256").update("proar:appointment:"+phone).digest("hex");
/** Old send records lack physical-account evidence: they stay reviewable,
 * but cannot authorize an automatic mutation following reconnect/number swap. */
export function appointmentOriginAllowed(job:Record<string,unknown>|null|undefined,origin:WhatsAppOrigin|undefined,phone:string){
 if(!job||job.status!=="accepted"||typeof job.providerMessageId!=="string"||!job.providerMessageId||!origin||!validNumber(phone)||!validNumber(origin.accountNumber)||!origin.instance )return false;
 if(typeof job.appointmentSourceId==="string"){if(!job.appointmentSourceId.startsWith("appointment:")||job.sourceId!==verifiedSenderSource(job.appointmentSourceId,origin))return false;}else if(origin.channel!=="principal")return false;
 const expected=job.appointmentOrigin;
 if(!expected||typeof expected!=="object")return false;
 const proof=expected as Record<string,unknown>;
 return proof.channel===origin.channel&&proof.instance===origin.instance&&proof.accountNumber===origin.accountNumber&&job.appointmentRecipientFingerprint===appointmentRecipientFingerprint(phone);
}
