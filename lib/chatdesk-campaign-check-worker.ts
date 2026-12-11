import {applyCampaignCommand,type CampaignState} from "./chatdesk-campaign-library.ts";
import type {BroadcastSegment,BroadcastAudiencePreview} from "./chatdesk-broadcast-draft";
export type CampaignCheckDependencies={
 read:()=>Promise<CampaignState>;
 scan:(segment:BroadcastSegment)=>Promise<BroadcastAudiencePreview>;
 commit:(previous:CampaignState,next:CampaignState)=>Promise<"saved"|"conflict"|"error">;
 now:()=>number;
};
export async function processDueCampaignChecks(companyId:string,deps:CampaignCheckDependencies,limit=3,budgetMs=35000){
 const start=deps.now(),summary={checked:0,blocked:0,conflicts:0,errors:0,deferred:false};
 const initial=await deps.read();
 if(initial.companyId!==companyId)throw Error("Empresa inválida.");
 const due=initial.campaigns.filter(c=>c.status==="approved"&&c.check?.status==="scheduled"&&Number.isFinite(Date.parse(c.check.scheduledAt))&&Date.parse(c.check.scheduledAt)<=start).sort((a,b)=>Date.parse(a.check!.scheduledAt)-Date.parse(b.check!.scheduledAt)||a.id.localeCompare(b.id));
 const cap=Math.max(0,Math.min(3,Math.floor(limit)));
 summary.deferred=due.length>cap;
 for(const candidate of due.slice(0,cap)){
  if(deps.now()-start>=budgetMs){summary.deferred=true;break;}
  try{
   const current=await deps.read();if(current.companyId!==companyId)throw Error("Empresa inválida.");
   const c=current.campaigns.find(item=>item.id===candidate.id);
   if(!c||c.status!=="approved"||c.check?.status!=="scheduled"||c.check.scheduledAt!==candidate.check?.scheduledAt||Date.parse(c.check.scheduledAt)>deps.now())continue;
   if(c.history.length>=100){summary.errors++;continue;}
   let preview:BroadcastAudiencePreview;
   try{preview=await deps.scan(c.segment);}catch{preview={complete:false,eligible:null};}
   const next=applyCampaignCommand(current,{operation:"check_audience",id:c.id},"system-campaign-check",new Date(deps.now()).toISOString(),preview);
   const result=await deps.commit(current,next);
   if(result==="conflict"){summary.conflicts++;summary.deferred=true;continue;}
   if(result==="error"){summary.errors++;summary.deferred=true;continue;}
   if(next.campaigns.find(item=>item.id===c.id)?.check?.status==="checked")summary.checked++;else summary.blocked++;
  }catch{summary.errors++;summary.deferred=true;}
 }
 return summary;
}
