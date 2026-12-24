export type Availability="online"|"available"|"busy"|"away";
export type Presence={operatorKey:string;displayName:string;sectors:string[];status:Availability;at:number};
export const presenceTTL=120000;
export const retentionTTL=600000;
export function isAvailability(value:unknown):value is Availability{return value==="online"||value==="available"||value==="busy"||value==="away";}
export function visiblePresence(entries:Presence[],now:number,viewer:{operatorKey:string;admin:boolean;sectors:string[]}) {
 return entries.filter(e=>Number.isFinite(e.at)&&e.at<=now&&now-e.at<retentionTTL&&(viewer.admin||e.operatorKey===viewer.operatorKey||e.sectors.some(s=>viewer.sectors.includes(s)))).map(e=>({operatorKey:e.operatorKey,displayName:e.displayName,status:now-e.at<=presenceTTL?e.status:"unknown" as const})).sort((a,b)=>a.displayName.localeCompare(b.displayName,"pt-BR"));
}
export function mergePresence(entries:Presence[],current:Presence,now:number){
 return [...entries.filter(e=>e.operatorKey!==current.operatorKey&&Number.isFinite(e.at)&&e.at<=now&&now-e.at<retentionTTL),current].sort((a,b)=>b.at-a.at).slice(0,100);
}
