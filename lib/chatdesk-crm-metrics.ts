import type { CrmItem } from "./chatdesk-crm.ts";

export function crmNegotiationTotals(items: readonly CrmItem[]) {
 const rows = new Map<string,{owner:string;stage:"sent"|"approved";count:number;value:number}>();
 for(const item of items){
  if(item.stage!=="sent" && item.stage!=="approved")continue;
  const owner=item.commercialOwner || "";
  const key=JSON.stringify([owner,item.stage]);
  const row=rows.get(key) || {owner,stage:item.stage,count:0,value:0};
  row.count++;
  if(typeof item.value==="number" && Number.isFinite(item.value))row.value+=item.value;
  rows.set(key,row);
 }
 return [...rows.values()].sort((a,b)=>b.value-a.value || a.owner.localeCompare(b.owner,"pt-BR"));
}

export function crmServiceConversion(items: readonly CrmItem[]) {
 const rows = new Map<string,{service:string;count:number;converted:number}>();
 for(const item of items){
  if(!item.service || item.stage==="contact")continue;
  const row=rows.get(item.service) || {service:item.service,count:0,converted:0};
  row.count++;
  if(item.orderId)row.converted++;
  rows.set(item.service,row);
 }
 return [...rows.values()].sort((a,b)=>b.count-a.count || a.service.localeCompare(b.service,"pt-BR"));
}
