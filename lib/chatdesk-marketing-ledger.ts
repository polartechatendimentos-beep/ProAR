import {marketingContactDecision,campaignReadiness,type MarketingAttempt,type MarketingCandidate} from "./chatdesk-marketing-preflight.ts";
import type {Campaign} from "./chatdesk-campaign-library";
export const MARKETING_LEDGER_LIMIT=200;
type AttemptStatus=MarketingAttempt["status"];
export type LedgerAttempt=MarketingAttempt&{id:string;updatedAt:string;startedAt?:string;providerMessageId?:string;events:{status:AttemptStatus|"started";at:string}[]};
export type MarketingLedger={companyId:string;contactKey:string;revision:number;baseline:{verifiedAt:string;reference:string;actor:string};attempts:LedgerAttempt[]};
export class LedgerError extends Error{readonly code:string;constructor(code:string){super(code);this.code=code;}}
const statuses=new Set(["reserved","accepted","unknown","delivered","read","failed","cancelled"]);
const validId=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9:_-]{1,150}$/.test(v);
const validProviderId=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9._:=+/-]{1,300}$/.test(v);
const timestamp=(v:unknown):v is string=>typeof v==="string"&&Number.isFinite(Date.parse(v));
export function validateMarketingLedger(raw:unknown,companyId:string,contactKey:string):MarketingLedger{
 if(!raw||typeof raw!=="object")throw new LedgerError("history_unavailable");
 const s=raw as MarketingLedger;
 if(s.companyId!==companyId||s.contactKey!==contactKey||!Number.isSafeInteger(s.revision)||s.revision<1||!s.baseline||!timestamp(s.baseline.verifiedAt)||!validId(s.baseline.reference)||typeof s.baseline.actor!=="string"||!s.baseline.actor.trim()||!Array.isArray(s.attempts)||s.attempts.length>MARKETING_LEDGER_LIMIT)throw new LedgerError("history_unavailable");
 const ids=new Set<string>();
 for(const a of s.attempts){
  if(!a||a.companyId!==companyId||a.contactKey!==contactKey||!validId(a.id)||ids.has(a.id)||!validId(a.campaignId)||!statuses.has(a.status)||!timestamp(a.at)||!timestamp(a.updatedAt)||Date.parse(a.updatedAt)<Date.parse(a.at)||!Array.isArray(a.events)||!a.events.length||a.events.length>10||a.events.some(e=>!e||!timestamp(e.at)||(!statuses.has(e.status)&&e.status!=="started"))||a.startedAt!==undefined&&(!timestamp(a.startedAt)||Date.parse(a.startedAt)<Date.parse(a.at)||Date.parse(a.startedAt)>Date.parse(a.updatedAt))||a.providerMessageId!==undefined&&!validProviderId(a.providerMessageId))throw new LedgerError("history_unavailable");
  if(a.status==="cancelled"&&a.startedAt||!["reserved","cancelled"].includes(a.status)&&!a.startedAt||["accepted","delivered","read"].includes(a.status)&&!a.providerMessageId)throw new LedgerError("history_unavailable");
  ids.add(a.id);
 }
 return s;
}
/** Internal only: a verified reference to a complete baseline is mandatory. No inference from a missing row. */
export function initializeMarketingLedger(companyId:string,contactKey:string,baseline:MarketingLedger["baseline"],attempts:LedgerAttempt[]=[]){
 return validateMarketingLedger({companyId,contactKey,revision:1,baseline,attempts},companyId,contactKey);
}
export function ledgerContactDecision(ledger:MarketingLedger|null,campaign:Campaign,candidate:MarketingCandidate,now:number){
 if(candidate.consent!==true||candidate.optOut!==false)return "consent";
 if(!ledger)return "history_unavailable";
 validateMarketingLedger(ledger,candidate.companyId,candidate.contactKey);
 if(Date.parse(ledger.baseline.verifiedAt)>now)return "history_unavailable";
 const result=marketingContactDecision(ledger.companyId,campaign.id,candidate,ledger.attempts,true,now);
 // An unresolved reservation can still be dispatched; it must not coexist with another claim.
 if(result==="eligible"&&ledger.attempts.some(a=>a.status==="reserved"))return "frequency";
 return result;
}
export function reserveMarketingAttempt(ledger:MarketingLedger,campaign:Campaign,candidate:MarketingCandidate,id:string,at:string):MarketingLedger{
 const now=Date.parse(at);if(!Number.isFinite(now)||campaignReadiness(campaign,now)!=="provider_pending")throw new LedgerError("campaign_not_ready");
 const result=ledgerContactDecision(ledger,campaign,candidate,now);if(result!=="eligible")throw new LedgerError(result);
 if(!validId(id)||ledger.attempts.some(a=>a.id===id)||ledger.attempts.length>=MARKETING_LEDGER_LIMIT)throw new LedgerError("ledger_limit_or_duplicate");
 const attempt:LedgerAttempt={id,companyId:ledger.companyId,contactKey:ledger.contactKey,campaignId:campaign.id,at,status:"reserved",updatedAt:at,events:[{status:"reserved",at}]};
 return {...ledger,revision:ledger.revision+1,attempts:[...ledger.attempts,attempt]};
}
type Transition={status:"started"|"cancelled"|"accepted"|"unknown"|"failed"|"delivered"|"read";providerMessageId?:string};
export function transitionMarketingAttempt(ledger:MarketingLedger,id:string,transition:Transition,at:string):MarketingLedger{
 validateMarketingLedger(ledger,ledger.companyId,ledger.contactKey);
 const a=ledger.attempts.find(x=>x.id===id),to=transition.status;
 if(!a||!timestamp(at)||Date.parse(at)<Date.parse(a.updatedAt))throw new LedgerError("invalid_transition");
 const allowed=to==="started"?a.status==="reserved"&&!a.startedAt:
 to==="cancelled"?a.status==="reserved"&&!a.startedAt:
 to==="accepted"?(a.status==="reserved"&&!!a.startedAt||a.status==="unknown")&&validProviderId(transition.providerMessageId):
 to==="unknown"?a.status==="reserved"&&!!a.startedAt:
 to==="failed"?a.status==="reserved"&&!!a.startedAt||a.status==="accepted"||a.status==="unknown":
 to==="delivered"?a.status==="accepted"&&transition.providerMessageId===a.providerMessageId:
 to==="read"?(a.status==="accepted"||a.status==="delivered")&&transition.providerMessageId===a.providerMessageId:false;
 if(!allowed||a.events.length>=10||to!=="accepted"&&to!=="delivered"&&to!=="read"&&transition.providerMessageId!==undefined)throw new LedgerError("invalid_transition");
 const next:LedgerAttempt={...a,status:to==="started"?"reserved":to,updatedAt:at,events:[...a.events,{status:to,at}],...(to==="started"?{startedAt:at}:{}),...(to==="accepted"?{providerMessageId:transition.providerMessageId}:{})};
 return {...ledger,revision:ledger.revision+1,attempts:ledger.attempts.map(x=>x.id===id?next:x)};
}
