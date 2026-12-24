import type {Campaign} from "./chatdesk-campaign-library.ts";
export type CampaignComparisonSide={id:string;name:string;sector:string;stage:string;editorialStatus:Campaign["status"];eligible:number|null;checkedAt:string|null;availability:"verified"|"pending"|"unavailable"};
const time=(value:unknown)=>typeof value==="string"&&/^[0-9]{4}-[0-9]{2}-[0-9]{2}T/.test(value)?Date.parse(value):NaN;
/** Only a current count with an exact historical check is evidence. Drafts are not deliveries. */
export function campaignComparisonSide(c:Campaign,now:number):CampaignComparisonSide{
 const base={id:c.id,name:c.name,sector:c.segment.sector||"Todos",stage:c.segment.stage||"Todas",editorialStatus:c.status};
 const check=c.check;
 if(c.status!=="approved"||check?.status!=="checked")return {...base,eligible:null,checkedAt:null,availability:check?.status==="blocked"?"unavailable":"pending"};
 const checked=time(check.checkedAt),scheduled=time(check.scheduledAt);
 if(typeof check.eligible!=="number"||!Number.isSafeInteger(check.eligible)||check.eligible<0||!Number.isFinite(now)||!Number.isFinite(checked)||!Number.isFinite(scheduled)||checked<scheduled||checked>now)return {...base,eligible:null,checkedAt:null,availability:"unavailable"};
 const events=Array.isArray(c.history)?c.history:[];
 let last=-1;for(let i=events.length-1;i>=0;i--)if(events[i].action==="check_audience"){last=i;break;}
 const proof=last>=0?events[last]:undefined;
 if(!proof||proof.at!==check.checkedAt||proof.check?.status!=="checked"||proof.check.checkedAt!==check.checkedAt||proof.check.scheduledAt!==check.scheduledAt||proof.check.eligible!==check.eligible||!proof.actor?.trim()||events.slice(last+1).some(event=>event.action==="edit"||event.action==="reopen"||event.action==="archive"||event.action==="schedule_check"||event.action==="cancel_check"))return {...base,eligible:null,checkedAt:null,availability:"unavailable"};
 return {...base,eligible:check.eligible,checkedAt:check.checkedAt!,availability:"verified"};
}
export function compareSavedCampaigns(campaigns:Campaign[],leftId:string,rightId:string,now:number){
 if(!leftId||!rightId||leftId===rightId)return null;
 const left=campaigns.filter(c=>c.id===leftId),right=campaigns.filter(c=>c.id===rightId);
 if(left.length!==1||right.length!==1)return null;
 const a=campaignComparisonSide(left[0],now),b=campaignComparisonSide(right[0],now);
 return {a,b,sameSegment:a.sector===b.sector&&a.stage===b.stage,sameText:left[0].message===right[0].message,delta:a.eligible!==null&&b.eligible!==null?b.eligible-a.eligible:null,countsAtSameTime:a.checkedAt!==null&&a.checkedAt===b.checkedAt};
}
