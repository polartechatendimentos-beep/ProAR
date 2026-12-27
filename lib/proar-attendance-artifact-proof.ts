import {createHash,createHmac,timingSafeEqual} from "node:crypto";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";
export type AttendanceArtifactProof={companyId:string;actor:string;phone:string;origin:WhatsAppOrigin;eventId:string;recordId:string;kind:"os-report"|"nfse"|"boleto"|"pix";stateRevision:number;chatRevision:number;requestId:string;sha256:string;expiresAt:number};
export const artifactHash=(bytes:Uint8Array)=>createHash("sha256").update(bytes).digest("hex");
const mac=(value:string,secret:string)=>createHmac("sha256",secret).update("attendance-artifact:v1:"+value).digest("hex");
export function signAttendanceArtifact(proof:AttendanceArtifactProof,secret:string){
 const value=Buffer.from(JSON.stringify(proof)).toString("base64url");return value+"."+mac(value,secret);
}
export function verifyAttendanceArtifact(value:unknown,secret:string,now=Date.now()):AttendanceArtifactProof|null{
 if(typeof value!=="string"||value.length>4096||!secret||!Number.isFinite(now))return null;
 const m=/^([A-Za-z0-9_-]+)\.([a-f0-9]{64})$/.exec(value);if(!m)return null;
 try{
  if(!timingSafeEqual(Buffer.from(m[2],"hex"),Buffer.from(mac(m[1],secret),"hex")))return null;
  const p=JSON.parse(Buffer.from(m[1],"base64url").toString("utf8")) as AttendanceArtifactProof;
  if(!p||typeof p.companyId!=="string"||!p.companyId||typeof p.actor!=="string"||!p.actor||! /^[1-9]\d{9,14}$/.test(p.phone)||!p.origin||!["principal","2","3","4"].includes(p.origin.channel)||!p.origin.accountNumber||! /^[1-9]\d{9,14}$/.test(p.origin.accountNumber)||typeof p.origin.instance!=="string"||!p.origin.instance||typeof p.eventId!=="string"||!p.eventId||typeof p.recordId!=="string"||!p.recordId||!["os-report","nfse","boleto","pix"].includes(p.kind)||!Number.isSafeInteger(p.stateRevision)||!Number.isSafeInteger(p.chatRevision)||! /^[a-f0-9-]{36}$/i.test(p.requestId)||! /^[a-f0-9]{64}$/.test(p.sha256)||!Number.isSafeInteger(p.expiresAt)||p.expiresAt<=now||p.expiresAt>now+300000)return null;
  return p;
 }catch{return null;}
}
