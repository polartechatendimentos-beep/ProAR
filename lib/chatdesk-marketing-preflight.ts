import type {Campaign,CampaignState} from "./chatdesk-campaign-library";
export const MARKETING_MIN_INTERVAL_DAYS=7;
export const MARKETING_MAX_PER_30_DAYS=3;
export const MARKETING_CHECK_MAX_AGE_MINUTES=30;
const day=86400000;
export type MarketingAttempt={companyId:string;contactKey:string;campaignId:string;at:string;status:"reserved"|"accepted"|"unknown"|"delivered"|"read"|"failed"|"cancelled"};
export type MarketingCandidate={companyId:string;contactKey:string;consent:boolean;optOut:boolean};
export type MarketingDecision="eligible"|"consent"|"duplicate"|"frequency"|"history_unavailable";
const countsForSafety=new Set(["reserved","accepted","unknown","delivered","read","failed"]);
/** Pure preflight policy. No connector, persistence, or message delivery. Failed/uncertain attempts are conservatively counted. */
export function marketingContactDecision(companyId:string,campaignId:string,candidate:MarketingCandidate,history:MarketingAttempt[],historyComplete:boolean,now:number):MarketingDecision{
 if(candidate.companyId!==companyId||candidate.consent!==true||candidate.optOut!==false)return "consent";
 if(!companyId||!campaignId||!candidate.contactKey||!historyComplete||!Number.isFinite(now))return "history_unavailable";
 const own=history.filter(h=>h.companyId===companyId&&h.contactKey===candidate.contactKey);
 if(own.some(h=>!countsForSafety.has(h.status)&&h.status!=="cancelled"||!Number.isFinite(Date.parse(h.at))||Date.parse(h.at)>now||!h.campaignId))return "history_unavailable";
 const attempts=own.filter(h=>countsForSafety.has(h.status));
 if(attempts.some(h=>h.campaignId===campaignId))return "duplicate";
 if(attempts.some(h=>now-Date.parse(h.at)<MARKETING_MIN_INTERVAL_DAYS*day)||attempts.filter(h=>now-Date.parse(h.at)<30*day).length>=MARKETING_MAX_PER_30_DAYS)return "frequency";
 return "eligible";
}
export function campaignReadiness(c:Campaign,now:number){
 if(c.status!=="approved")return "approval";
 if(c.check?.status!=="checked"||typeof c.check.eligible!=="number"||!Number.isSafeInteger(c.check.eligible)||c.check.eligible<0)return "check";
 const at=Date.parse(c.check.checkedAt||"");
 if(!Number.isFinite(now)||!Number.isFinite(at)||at>now||now-at>=MARKETING_CHECK_MAX_AGE_MINUTES*60000)return "stale";
 if(!c.check.eligible)return "empty";
 // No live marketing ledger/provider yet: never report a campaign as ready to send.
 return "provider_pending";
}
export function campaignOperationalSummary(campaigns:CampaignState["campaigns"],now:number){
 const count=(condition:(c:Campaign)=>boolean)=>campaigns.filter(condition).length;
 const events=campaigns.flatMap(c=>c.history.filter(h=>h.action==="check_audience"&&h.check&&(h.check.status==="checked"||h.check.status==="blocked")));
 return {total:campaigns.length,drafts:count(c=>c.status==="draft"),review:count(c=>c.status==="review"),approved:count(c=>c.status==="approved"),archived:count(c=>c.status==="archived"),
 scheduled:count(c=>c.status==="approved"&&c.check?.status==="scheduled"),overdue:count(c=>c.status==="approved"&&c.check?.status==="scheduled"&&Date.parse(c.check.scheduledAt)<=now),
 checked:count(c=>c.status==="approved"&&c.check?.status==="checked"),blocked:count(c=>c.status==="approved"&&c.check?.status==="blocked"),
 fresh:count(c=>campaignReadiness(c,now)==="provider_pending"),stale:count(c=>campaignReadiness(c,now)==="stale"),
 historicalChecks:events.length,historicalBlocked:events.filter(e=>e.check?.status==="blocked").length,automaticChecks:events.filter(e=>e.actor==="system-campaign-check").length};
}
export const marketingDecisionLabels:Record<MarketingDecision,string>={eligible:"Elegível na simulação",consent:"Sem autorização ou com recusa",duplicate:"Campanha já registrada",frequency:"Limite de frequência",history_unavailable:"Histórico indisponível"};
