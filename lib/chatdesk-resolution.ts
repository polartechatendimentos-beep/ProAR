import type {ChatConversation} from "./chatdesk-local.ts";

export const resolutionOutcomes={resolved:"Resolvido pela equipe",unresolved:"Encerrado sem resolver"} as const;
export type ResolutionOutcome=keyof typeof resolutionOutcomes;
export type ResolutionRecord={outcome:ResolutionOutcome;at:string;by:string};
export const isResolutionOutcome=(value:unknown):value is ResolutionOutcome=>value==="resolved"||value==="unresolved";
const WINDOW=7*86_400_000;

/** A convenience panel for loaded primary WhatsApp records, never a satisfaction or population rate. */
export function summarizeChatResolution(items:readonly ChatConversation[],company:string,now:number,partial:boolean){
 const result={sampleSize:0,closed:0,resolved:0,unresolved:0,unclassified:0,withoutDate:0,partial};
 if(!Number.isFinite(now)||!company)return result;
 const rows=new Map<string,ChatConversation>();
 for(const item of items){
  if(item.companyId!==company||item.channelId||!item.phone)continue;
  const known=rows.get(item.phone);
  if(!known||known.revision<item.revision)rows.set(item.phone,item);
 }
 result.sampleSize=rows.size;
 for(const item of rows.values()){
  if(item.stage!=="Concluído")continue;
  const at=Date.parse(item.lastClosedAt||"");
  if(!Number.isFinite(at)||at>now){result.withoutDate++;continue;}
  if(at<now-WINDOW)continue;
  result.closed++;
  const evidence=item.lastResolution;
  if(!evidence||evidence.at!==item.lastClosedAt||!evidence.by?.trim()||!isResolutionOutcome(evidence.outcome))result.unclassified++;
  else result[evidence.outcome]++;
 }
 return result;
}
