import {candidateQuickSlots,type QuickSlot} from "./quick-schedule-local.ts";
import {planTeamAssignment} from "./agenda-team-planning.ts";
import type {AgendaOrder} from "./agenda-calendar.ts";
import type {FieldServiceType,FieldTechnician} from "./field-service-competencies.ts";
import type {ActionState,ActionRow} from "./chatdesk-actions.ts";
type RankedSlot=QuickSlot&{employeeId:string;sameArea:number;load:number};
const normalized=(v:unknown)=>typeof v==="string"?v.normalize("NFD").replace(/\p{Diacritic}/gu,"").trim().toLowerCase():"";
const exactClosed=(v:unknown)=>/^(cancelad[oa]|concluid[oa]|finalizad[oa]|encerrad[oa]|faturad[oa])$/.test(normalized(v));
/** Legacy custom labels like "Não concluída" must not free the calendar. */
function conservativeOrders(orders:ActionRow[]){
 return orders.map(o=>/cancelad|concluid|finalizad|encerrad|faturad/.test(normalized(o.status))&&!exactClosed(o.status)?{...o,status:"Pendente de confirmação"}:o);
}
const targetId="__proar_ia_regional_preview__";
/** Read-only ranking: keep the earliest time; at that time prefer confirmed
 * same-city/UF adjacency, then verified workload. No distance/ETA is invented.
 * A known different city with zero gap cannot be offered automatically. */
export function autonomousRegionalSlots(state:ActionState,companyId:string,customer:ActionRow,address:string,staff:ActionRow[],serviceType:FieldServiceType,date:string,requestedTime:string|null,now:Date,duration:number):RankedSlot[]{
 if(!companyId||typeof customer.id!=="string"||!customer.id||!address||state.customers.filter(c=>c.id===customer.id).length!==1||state.serviceOrders.some(o=>o.id===targetId))return [];
 const orders=conservativeOrders(state.serviceOrders);
 const profiles:FieldTechnician[]=staff.map(s=>({id:String(s.id??""),name:String(s.name??""),status:/^ativ[oa]$/i.test(String(s.status??"").trim())?"Ativo":String(s.status??""),serviceCompetencies:s.serviceCompetencies}));
 const available=candidateQuickSlots(orders,staff,date,requestedTime,now,duration,100);
 const ranked:RankedSlot[]=[];
 for(const time of [...new Set(available.map(s=>s.time))]){
  const target:AgendaOrder={id:targetId,companyId,client:"",unit:"",customerId:customer.id,service:"",serviceType,tech:"",date,time,address,status:"Aberta",tone:"blue",estimatedDurationMinutes:duration};
  const plan=planTeamAssignment({companyId,staff:profiles,orders:[...orders as unknown as AgendaOrder[],target],customers:state.customers,target,date,time,durationMinutes:duration});
  if(!plan.valid)continue;
  for(const candidate of available.filter(s=>s.time===time)){
   const matches=plan.candidates.filter(p=>p.name===candidate.tech);
   if(matches.length!==1||matches[0].conflict||matches[0].uncertain)continue;
   const match=matches[0],area=plan.region;
   const adjacent=[match.previous,match.next];
   if(area&&adjacent.some(next=>next?.region&&normalized(next.region)!==normalized(area)&&next.gapMinutes===0))continue;
   ranked.push({...candidate,employeeId:match.id,sameArea:match.sameArea,load:match.load});
  }
 }
 return ranked.sort((a,b)=>a.time.localeCompare(b.time)||b.sameArea-a.sameArea||a.load-b.load||a.tech.localeCompare(b.tech,"pt-BR"));
}
