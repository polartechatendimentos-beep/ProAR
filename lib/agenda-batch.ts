import {agendaToday,validAgendaDate,closedAgendaOrder,type AgendaOrder} from "./agenda-calendar.ts";
import {customerHierarchy,hierarchySelection,type HierarchyRecord} from "./customer-hierarchy.ts";
import {searchCustomerLocations,type LocationSearchCustomer} from "./customer-location-search.ts";
import {candidateQuickSlots,parseQuickSchedule} from "./quick-schedule-local.ts";
import {assertOrderScheduleChanges,exploreOrderSchedule} from "./order-schedule-validation.ts";
import {nextDesktopOsId} from "./desktop-os-offline.ts";
export type BatchVisit={key:string;query:string;customerId:string;structureId:string;address:string;date:string;time:string;tech:string;duration:number;service:string;serviceType?:string;issue?:string};
export const batchServiceTypes=["Manutenção preventiva (PMOC)","Manutenção corretiva","Instalação / infraestrutura","Higienização","Vistoria / orçamento","Atendimento técnico"] as const;
export type BatchStaff={id:string;name:string;status?:string;employeeRole?:string;category?:string;accessProfile?:string;workdayStart?:string;workdayEnd?:string};
type Row=AgendaOrder&{avatar:string;request:string;whatsappUpdatesEnabled:false;whatsappAppointmentReminderEnabled:false;whatsappStatusUpdatesEnabled:false;npsEnabled:false;pmocRepeatEnabled:false};
const fold=(value:unknown)=>String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase().replace(/\s+/g," ");
export function emptyBatchVisit(key:string,date:string,tech=""):BatchVisit{return {key,query:"",customerId:"",structureId:"",address:"",date,time:"",tech,duration:120,service:""};}
export function parseBatchVisits(text:string,date:string,tech:string,customers:LocationSearchCustomer[],structures:HierarchyRecord[],makeKey:()=>string,now=new Date()):BatchVisit[]{
 const lines=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 if(!lines.length||lines.length>20||text.length>15000)throw new Error("Informe entre 1 e 20 atendimentos, um por linha.");
 return lines.map(line=>{
  const draft=emptyBatchVisit(makeKey(),date,tech);
  try{
   const parsed=parseQuickSchedule(line,now),f=parsed.fields;
   const query=f.client.phone||f.client.name||"";
   // A suggestion is not a binding. The operator must choose the client/location.
   const suggestions=searchCustomerLocations(customers,structures,parsed.locationName||query);
   const named=parsed.locationName||query;
   const exact=suggestions.filter(x=>fold(x.name)===fold(named)||x.match==="phone"||x.match==="document");
   const address=f.address.street&&f.address.number?[f.address.street,f.address.number,f.address.neighborhood,f.address.city,f.address.state,f.address.zipCode,f.address.complement].filter(Boolean).join(", "):"";
   return {...draft,query:exact.length===1?exact[0].name:named,address,date:f.appointment.date||(!parsed.uncertainDate?date:""),time:f.appointment.time||"",serviceType:f.appointment.service==="Instalação"?"Instalação / infraestrutura":f.appointment.service==="PMOC"?"Manutenção preventiva (PMOC)":f.appointment.service==="Remoção"?"Atendimento técnico":f.appointment.service||undefined,service:[f.appointment.service,f.appointment.notes].filter(Boolean).join(" • "),issue:!query?"Confira o cliente interpretado.":undefined};
  }catch(e){return {...draft,query:line,issue:e instanceof Error?e.message:"Revise esta linha manualmente."};}
 });
}
export function prepareBatchVisits(visits:BatchVisit[],customers:LocationSearchCustomer[],structures:HierarchyRecord[],staff:BatchStaff[],orders:AgendaOrder[],now=new Date()){
 if(!visits.length||visits.length>20||new Set(visits.map(v=>v.key)).size!==visits.length)throw new Error("Lote inválido ou com identificadores repetidos.");
 const additions:Row[]=[],confirmed:string[]=[];
 for(const [index,v] of visits.entries()){
  const error=(message:string):never=>{throw new Error("Atendimento "+(index+1)+": "+message);};
  if(!/^[a-zA-Z0-9-]{12,100}$/.test(v.key))error("Identificador inválido.");
  const customer=customers.filter(c=>c.id===v.customerId&&!/inativ|cancelad|exclu/i.test(c.status||""));
  if(customer.length!==1)error("Selecione um cliente ativo.");
  const location=hierarchySelection(customer[0],customerHierarchy(customer[0],structures,customers),v.structureId);
  const eligible=staff.filter(s=>fold(s.name)===fold(v.tech)&&/^ativ[oa]$/.test(fold(s.status)));
  if(eligible.length!==1||staff.filter(s=>fold(s.name)===fold(v.tech)).length!==1)error("Selecione um técnico ativo e sem homônimos.");
  if(!validAgendaDate(v.date)||v.date<agendaToday(now)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(v.time)||!Number.isInteger(v.duration)||v.duration<15||v.duration>480)error("Confira data, horário e duração (15–480 min).");
  if(v.date===agendaToday(now)&&v.time<=now.toLocaleTimeString("pt-BR",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit",hour12:false}))error("O horário já passou.");
  if(!v.address.trim()||v.address.length>500||!v.service.trim()||v.service.length>800)error("Confirme endereço e serviço.");
  const row:Row={id:nextDesktopOsId([...orders,...additions]),creationRequestId:v.key,client:customer[0].name,customerId:customer[0].id,unit:location.unit||"Unidade principal",unitId:location.unitId,sector:location.sector||undefined,sectorId:location.sectorId,room:location.room||undefined,roomId:location.roomId,structureId:location.structureId,address:v.address.trim(),date:v.date,time:v.time,tech:eligible[0].name,employeeId:eligible[0].id,techId:eligible[0].id,estimatedDurationMinutes:v.duration,service:v.service.trim(),serviceType:batchServiceTypes.find(t=>t===v.serviceType)||"Atendimento técnico",request:v.service.trim(),status:"Agendada",tone:"violet",avatar:customer[0].name.split(/\s+/).slice(0,2).map(s=>s[0]).join("").toUpperCase(),whatsappUpdatesEnabled:false,whatsappAppointmentReminderEnabled:false,whatsappStatusUpdatesEnabled:false,npsEnabled:false,pmocRepeatEnabled:false};
  const prior=orders.filter(o=>o.creationRequestId===v.key);
  if(prior.length){
   if(prior.length!==1||(["customerId","structureId","date","time","tech","address","service","serviceType","estimatedDurationMinutes"] as const).some(k=>String(prior[0][k]??"")!==String(row[k]??"")))error("Este pedido já existe com outros dados. Abra a OS original.");
   confirmed.push(prior[0].id);continue;
  }
  if([...orders,...additions].some(o=>!closedAgendaOrder(o)&&o.customerId===row.customerId&&(o.structureId||"")===(row.structureId||"")&&o.date===row.date&&o.time===row.time))error("Já existe atendimento deste cliente/local neste horário.");
  additions.push(row);confirmed.push(row.id);
 }
 assertOrderScheduleChanges(orders, [...additions,...orders],staff);
 return {additions,confirmed};
}
export function suggestBatchTime(visit:BatchVisit,orders:AgendaOrder[],staff:BatchStaff[],drafts:BatchVisit[]=[],now=new Date()){
 const provisional=drafts.filter(row=>row.key!==visit.key&&row.date&&row.time&&row.tech&&row.duration>0&&!orders.some(o=>o.creationRequestId===row.key)).map(row=>({id:row.key,creationRequestId:row.key,date:row.date,time:row.time,tech:row.tech,estimatedDurationMinutes:row.duration,status:"Agendada"}));
 const combined=[...orders,...provisional];
 const matching=staff.filter(s=>fold(s.name)===fold(visit.tech));
 if(matching.length!==1)return null;
 // Only use known workday and explicit availability for unsolicited slot suggestions.
 if(!visit.time)return candidateQuickSlots(combined,matching,visit.date,null,now,visit.duration,1)[0]?.time||null;
 const next=exploreOrderSchedule(combined,staff,{date:visit.date,time:visit.time,tech:visit.tech,durationMinutes:visit.duration,creationRequestId:visit.key}).nextTime;
 return next&&candidateQuickSlots(combined,matching,visit.date,next,now,visit.duration,1).length?next:null;
}
export function batchTravelReview(visits:BatchVisit[]){
 const toMinutes=(time:string)=>Number(time.slice(0,2))*60+Number(time.slice(3));
 const sorted=visits.filter(v=>v.date&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v.time)&&v.tech&&v.duration>0).sort((a,b)=>a.date.localeCompare(b.date)||a.tech.localeCompare(b.tech)||a.time.localeCompare(b.time));
 return sorted.flatMap((v,i)=>{const next=sorted[i+1];if(!next||v.date!==next.date||v.tech!==next.tech)return [];
 const gap=toMinutes(next.time)-toMinutes(v.time)-v.duration;
 return [{from:v.query||v.key,to:next.query||next.key,gap,differentAddress:fold(v.address)!==fold(next.address),key:v.key+":"+next.key}];});
}
