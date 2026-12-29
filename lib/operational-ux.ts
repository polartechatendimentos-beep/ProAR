/** UI preferences only. Never use local preferences as authorization. */
export function allowedFavorites(value: unknown, all: readonly string[], allowed: (name:string)=>boolean): string[] {
 if(!Array.isArray(value))return [];
 return [...new Set(value.filter((name):name is string=>typeof name==="string"&&all.includes(name)&&allowed(name)))].slice(0,6);
}
export function toggleFavorite(current:readonly string[],name:string,all:readonly string[],allowed:(name:string)=>boolean):string[]{
 const safe=allowedFavorites(current,all,allowed);
 if(!all.includes(name)||!allowed(name))return safe;
 return safe.includes(name)?safe.filter(item=>item!==name):safe.length>=6?safe:[...safe,name];
}
type Related={id?:string;customerId?:string;name?:string;service?:string;date?:string;createdAt?:string;status?:string};
export type RelatedGroup={label:string;tone:string;rows?:readonly Related[]};
/** Scheduled/record dates, not an invented creation event; strictly explicit customer links. */
export function quickCustomerTimeline(groups:readonly RelatedGroup[],id:string){
 if(!id)return [];
 return groups.flatMap(group=>(group.rows??[]).filter(row=>row.customerId===id&&row.id&&/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(row.date||row.createdAt||"")).map(row=>({
  key:group.label+":"+row.id,label:group.label,tone:group.tone,title:row.name||row.service||row.id!,date:(row.date||row.createdAt||"").slice(0,10),status:row.status
 }))).sort((a,b)=>b.date.localeCompare(a.date)||a.key.localeCompare(b.key)).slice(0,8);
}
export const mobileOrderFilterTone:Record<string,string>={today:"cyan",upcoming:"violet",overdue:"rose",active:"amber",open:"cyan",all:"neutral",completed:"emerald",cancelled:"neutral",unassigned:"amber"};
