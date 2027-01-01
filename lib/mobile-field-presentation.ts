import type { MobileFieldOrder } from "./mobile-field";
import type { OrderDraft } from "./mobile-order-drafts";

const brDateTime=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});

/** A stored ISO instant is displayed in the operating timezone, not the browser's timezone. */
export function fieldDateTime(value: string|number|undefined) {
  // Never guess the timezone of a malformed or zone-less event.
  if(typeof value==="string"&&!/T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:\d{2})$/i.test(value))return "Horário não confirmado";
  const time=typeof value==="number"?value:typeof value==="string"?Date.parse(value):NaN;
  return Number.isFinite(time)?brDateTime.format(time):"Horário não confirmado";
}

const truthKeys=(value:Record<string,boolean>|undefined)=>Object.keys(value||{}).filter(k=>value?.[k]===true).sort();
const nonemptyEntries=(value:Record<string,string>|undefined)=>Object.entries(value||{}).filter(([,item])=>item!=="").sort(([a],[b])=>a.localeCompare(b));
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const sortedIds=(values:string[]|undefined)=>[...new Set(values||[])].sort();

/** Opening an existing OS is a read, not an edit. Keep every explicit new attachment
 * and pending idempotent operation, and compare editable fields including removals. */
export function hasFieldDraftChanges(draft:OrderDraft,order:MobileFieldOrder) {
  return Boolean(draft.billingDraft?.mode==="confirmed"||draft.pendingSubmission||draft.before||draft.after||draft.signature||draft.signerName||
    draft.beforePhotos?.length||draft.afterPhotos?.length||draft.equipmentLabelPhotos?.length||
    draft.report!==(order.executedService||"")||draft.diagnosis!==(order.diagnosis||"")||
    (draft.observations||"")!==(order.observations||"")||
    Boolean(draft.equipmentLabelAbsent)!==Boolean(order.equipmentLabelAbsent)||
    (draft.equipmentLabelAbsentReason||"")!==(order.equipmentLabelAbsentReason||"")||
    !same(nonemptyEntries(draft.measurements),nonemptyEntries(order.measurements))||
    !same(truthKeys(draft.checklist),truthKeys(order.mobileChecklist))||
    !same(sortedIds(draft.equipmentIds),sortedIds(order.equipmentIds)));
}

/** The projection determines visibility; a previously cached draft is never proof
 * that a user is still authorized. */
export function allowedMobileOrder(orders:MobileFieldOrder[],id:string|null) {
  return id?orders.find(order=>order.id===id):undefined;
}
