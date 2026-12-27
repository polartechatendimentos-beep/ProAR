import type {ActionState,ActionRow} from "./chatdesk-actions.ts";
import {matchInboundCustomer} from "./proar-inbound-customer.ts";
import {customerHierarchy} from "./customer-hierarchy.ts";
import {agendaToday,validAgendaDate} from "./agenda-calendar.ts";
import {pmocPlanReadiness} from "./pmoc-plan-readiness.ts";
import type {PmocVisitPlan} from "./pmoc-visit-monitor.ts";
type Summary={status:"verified"|"needs_review";active?:number;review?:number;legacyUnlinked?:boolean};
export type CustomerCoverageSummary={locations?:Summary&{units?:number;sectors?:number;rooms?:number};pmoc?:Summary;publicContracts?:Summary};
type Allowed={locations:boolean;pmoc:boolean;publicContracts:boolean};
const text=(v:unknown)=>typeof v==="string"?v.trim():"";
const norm=(v:unknown)=>text(v).normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
const idOk=(r:ActionRow)=>typeof r.id==="string"&&r.id!==""&&r.id===r.id.trim();
const unique=(all:readonly ActionRow[],own:readonly ActionRow[])=>own.every(r=>idOk(r)&&all.filter(v=>v.id===r.id).length===1);
const pending:Summary={status:"needs_review"};
const date=(v:unknown):v is string=>typeof v==="string"&&validAgendaDate(v);
const inactive=(v:unknown)=>/^(?:inativ[ao]|cancelad[ao]|encerrad[ao]|suspens[ao]|arquivad[ao])$/.test(norm(v));
/** Only explicit tenant records, never by similar name, invoice or OS alone.
 * No addresses, names, document numbers, contract amounts or compliance claims.
 * Separate authorization is required for PMOC and public contracts. */
export function customerCoverageSummary(state:ActionState,phone:string,allowed:Allowed,now=new Date()):CustomerCoverageSummary|null{
 const match=matchInboundCustomer(state.customers,phone);
 if(match.status!=="found"||!match.customerId||!Number.isFinite(now.getTime()))return null;
 const client=state.customers.find(row=>row.id===match.customerId);if(!client)return null;
 const customerId=match.customerId,name=text(client.name),today=agendaToday(now),out:CustomerCoverageSummary={};
 const legacy=(rows:ActionRow[],link:string)=>rows.some(r=>!r[link]&&norm(r.client)===norm(name)&&Boolean(name));
 if(allowed.locations){
  const all=state.moduleRecords["Unidades e setores"];
  if(!Array.isArray(all))out.locations=pending;
  else{
   const owned=all.filter(r=>r.customerId===customerId);
   if(!unique(all,owned)||!name)out.locations={...pending,legacyUnlinked:legacy(all,"customerId")};
   else{
    const active=owned.filter(r=>/^ativ[oa]$/.test(norm(r.status)));
    const hierarchy=customerHierarchy({id:customerId,name},active);
    const valid=hierarchy.filter(n=>!n.issue&&n.kind!=="other"),unknown=owned.filter(r=>!inactive(r.status)&&!/^ativ[oa]$/.test(norm(r.status))).length;
    const review=hierarchy.length-valid.length+unknown;
    out.locations={status:review?"needs_review":"verified",units:valid.filter(n=>n.kind==="unit").length,sectors:valid.filter(n=>n.kind==="sector").length,rooms:valid.filter(n=>n.kind==="room").length,review,legacyUnlinked:legacy(all,"customerId")};
   }
  }
 }
 if(allowed.pmoc){
  const all=state.moduleRecords.PMOC,equipment=state.moduleRecords.Equipamentos;
  if(!Array.isArray(all)||!Array.isArray(equipment))out.pmoc=pending;
  else{
   const owned=all.filter(r=>r.customerId===customerId),equipmentOwned=equipment.filter(r=>r.customerId===customerId);
   if(!unique(all,owned)||!unique(equipment,equipmentOwned))out.pmoc={...pending,legacyUnlinked:legacy(all,"customerId")};
   else{
    let active=0,review=0;
    for(const row of owned){
     if(inactive(row.status))continue;
     if(norm(row.status)!=="ativo"||!date(row.startsAt)||row.startsAt>today||row.expiresAt&&(!date(row.expiresAt)||row.expiresAt<today)){review++;continue;}
     const plan=row as unknown as PmocVisitPlan;
     if(pmocPlanReadiness(plan,[{id:customerId}],equipmentOwned,today).length){review++;continue;}active++;
    }
    out.pmoc={status:review?"needs_review":"verified",active,review,legacyUnlinked:legacy(all,"customerId")};
   }
  }
 }
 if(allowed.publicContracts){
  const all=state.moduleRecords.Certames;
  if(!Array.isArray(all))out.publicContracts=pending;
  else{
   // The public contract editor uses certameCustomerId, not the display name.
   const owned=all.filter(r=>r.certameCustomerId===customerId);
   if(!unique(all,owned))out.publicContracts={...pending,legacyUnlinked:legacy(all,"certameCustomerId")};
   else{
    let active=0,review=0;
    for(const row of owned){
     if(row.customerId&&row.customerId!==customerId){review++;continue;}
     if(inactive(row.status))continue;
     if(!["em vigencia","proximo do vencimento"].includes(norm(row.status))||!date(row.date)||!date(row.endDate)||row.date>today||row.endDate<today||row.endDate<row.date){review++;continue;}active++;
    }
    out.publicContracts={status:review?"needs_review":"verified",active,review,legacyUnlinked:legacy(all,"certameCustomerId")};
   }
  }
 }
 return out;
}
