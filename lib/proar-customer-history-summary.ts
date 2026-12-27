import type {ActionRow,ActionState} from "./chatdesk-actions.ts";
import {matchInboundCustomer} from "./proar-inbound-customer.ts";
import {equipmentWarranty} from "./chatdesk-equipment-warranty.ts";
import {agendaToday} from "./agenda-calendar.ts";
export type CustomerHistorySummary={
 service:{status:"verified"|"needs_review";completedCount?:number;returning?:boolean;lastCompletedAt?:string;missingCompletionDate?:boolean;legacyUnlinked?:boolean};
 equipment?:{status:"verified"|"needs_review";count?:number;estimatedWarrantyWithin?:number;expired?:number;unconfirmed?:number;legacyUnlinked?:boolean};
};
const clean=(v:unknown)=>typeof v==="string"?v.trim():"";
const norm=(v:unknown)=>clean(v).normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
const validId=(v:unknown)=>typeof v==="string"&&v.length>0&&v===v.trim();
const completion=(row:ActionRow)=>["concluido","concluida","finalizado","finalizada","encerrado","encerrada","faturado","faturada"].includes(norm(row.status));
function uniqueRows(rows:readonly ActionRow[],owned:readonly ActionRow[]){
 const ids=new Map<unknown,number>();for(const row of rows)ids.set(row.id,(ids.get(row.id)??0)+1);
 return owned.every(row=>validId(row.id)&&ids.get(row.id)===1);
}
/** Staff-only aggregate. An exact matched phone is a lookup hint, not proof
 * of authority to disclose anything to the customer. Never associate legacy
 * name-only rows, infer service from a scheduled date or promise a warranty. */
export function customerHistorySummary(state:ActionState,phone:string,canViewEquipment:boolean,now=new Date()):CustomerHistorySummary|null{
 const match=matchInboundCustomer(state.customers,phone);
 if(match.status!=="found"||!match.customerId||!Number.isFinite(now.getTime()))return null;
 const client=state.customers.find(row=>row.id===match.customerId);if(!client)return null;
 const name=norm(client.name),owned=state.serviceOrders.filter(row=>row.customerId===match.customerId);
 const legacyUnlinked=Boolean(name&&state.serviceOrders.some(row=>!row.customerId&&norm(row.client)===name));
 let service:CustomerHistorySummary["service"]={status:"needs_review"};
 if(uniqueRows(state.serviceOrders,owned)&&owned.every(row=>clean(row.status))){
  const completed=owned.filter(completion),dates=completed.map(row=>{
   const value=clean(row.completedAt)||clean(row.checkOutAt);
   const parsed=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)?Date.parse(value):NaN;
   return value&&Number.isFinite(parsed)&&parsed<=now.getTime()?new Date(parsed).toISOString():null;
  });
  const valid=dates.filter((v):v is string=>Boolean(v)).sort();
  service={status:"verified",completedCount:completed.length,returning:completed.length>0,lastCompletedAt:valid.at(-1),missingCompletionDate:dates.some(v=>!v),legacyUnlinked};
 }
 if(!canViewEquipment)return {service};
 const equipmentRows=state.moduleRecords.Equipamentos;
 if(!Array.isArray(equipmentRows))return {service,equipment:{status:"needs_review"}};
 const equipment=equipmentRows.filter(row=>row.customerId===match.customerId);
 if(!uniqueRows(equipmentRows,equipment))return {service,equipment:{status:"needs_review"}};
 const warranties=equipment.map(row=>equipmentWarranty(row,agendaToday(now)));
 return {service,equipment:{status:"verified",count:equipment.length,estimatedWarrantyWithin:warranties.filter(v=>v.state==="within").length,expired:warranties.filter(v=>v.state==="expired").length,unconfirmed:warranties.filter(v=>v.state!=="within"&&v.state!=="expired").length,legacyUnlinked:Boolean(name&&equipmentRows.some(row=>!row.customerId&&norm(row.client)===name))}};
}
