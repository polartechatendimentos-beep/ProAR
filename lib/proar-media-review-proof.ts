import {createHmac,timingSafeEqual} from "node:crypto";
import type {ChatConversation} from "./chatdesk-local.ts";
import type {AudioEvidence} from "./proar-attendance-audio-evidence.ts";
import type {PhotoEvidence} from "./proar-attendance-photo-evidence.ts";
export type MediaDraft=AudioEvidence|PhotoEvidence;
export type MediaProof={kind:"audio"|"photo";actor:string;settingsRevision:number;chatRevision:number;expiresAt:number;draft:MediaDraft};
export function signMediaReview(proof:MediaProof,secret:string){
 return createHmac("sha256",secret).update(JSON.stringify(proof)).digest("hex");
}
export function verifyMediaReview(proof:MediaProof,signature:unknown,secret:string,now:number){
 if(!proof||!Number.isFinite(now)||!Number.isSafeInteger(proof.expiresAt)||proof.expiresAt<=now||proof.expiresAt>now+300000||!Number.isSafeInteger(proof.chatRevision)||!Number.isSafeInteger(proof.settingsRevision)||typeof proof.actor!=="string"||!proof.actor||!["audio","photo"].includes(proof.kind)||!proof.draft||proof.draft.status!=="review_required"||typeof signature!=="string"||!/^[a-f0-9]{64}$/.test(signature))return false;
 try{return timingSafeEqual(Buffer.from(signature,"hex"),Buffer.from(signMediaReview(proof,secret),"hex"));}catch{return false;}
}

/** A durable 10-minute claim prevents concurrent paid provider calls for
 * the same attachment. Store only request metadata, never the unreviewed text. */
export function reserveMediaAnalysis(chat:ChatConversation,messageId:string,kind:"audio"|"photo",id:string,actor:string,now:number){
 const matches=chat.messages.filter(m=>m.id===messageId);
 if(matches.length!==1||!Number.isFinite(now)||!id||!actor)return null;
 const m=matches[0],previous=m.mediaAnalysis;
 if(m.audioEvidence||m.photoEvidence||previous&&(!Number.isFinite(Date.parse(previous.requestedAt))||now-Date.parse(previous.requestedAt)<600000))return null;
 return {...chat,updatedAt:new Date(now).toISOString(),messages:chat.messages.map(row=>row.id===messageId?{...row,mediaAnalysis:{kind,id,requestedAt:new Date(now).toISOString(),actor}}:row)};
}
