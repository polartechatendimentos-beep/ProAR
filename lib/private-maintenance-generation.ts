import {PRIVATE_PLAN_MODULE,privatePlanReserved} from "./private-maintenance-plan-draft.ts";
import {planApprovalEvidence,planGenerationPreview} from "./private-maintenance-activation.ts";
import {sameOptionImport} from "./budget-option-import.ts";
import {validAgendaDate} from "./agenda-calendar.ts";
import {employeeScheduleProblem} from "./order-schedule-validation.ts";
import {closedThrough,isLockedDate} from "./financial-lock.ts";
type Row=Record<string,unknown>;
type State={_companyId?:unknown;_revision?:unknown;customers?:Row[];serviceOrders?:Row[];moduleRecords?:Record<string,Row[]>};
export const PRIVATE_PLAN_ACTIVATION_MODULE="Ativações de manutenção";
const key=(v:unknown)=>typeof v==="string"?v.trim().toUpperCase():"";
const operation=(v:unknown):v is string=>typeof v==="string"&&/^[a-zA-Z0-9_-]{8,100}$/.test(v);
const note=(v:unknown,min:number,max:number):v is string=>typeof v==="string"&&v===v.trim()&&v.length>=min&&v.length<=max&&!/[\u0000-\u001f]/.test(v);
const asRows=(v:unknown):Row[]=>Array.isArray(v)?v:[];
const day=(now:string)=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(now));
const identityFields=["id","contractId","privateMaintenancePlanId","privateMaintenanceActivationId","privateMaintenanceDraftId","customerId","sourceType","sourceId","transactionType","value","date","dueDate","competenceDate","installmentNumber","installmentCount","serviceOrderId","purchaseId","saleId","empenhoId"] as const;
const visitFields=["id","contractId","privateMaintenancePlanId","privateMaintenanceActivationId","privateMaintenanceDraftId","privateMaintenanceVisitKey","privateMaintenanceTargetDate","privateMaintenanceScope","privateMaintenanceEquipmentCount","customerId","noCharge","noChargeReason","total"] as const;
const identity=(a:Row,b:Row,fields:readonly string[])=>fields.every(field=>sameOptionImport(a[field],b[field]));
export type PrivateGeneration={activation:Row; titles:Row[]; visits:Row[]};
export function preparePrivatePlanGeneration(state:State,data:Row,actor:string,now:string,operationId:string):PrivateGeneration{
 if(typeof data.companyId!=="string"||!data.companyId||state._companyId!==undefined&&state._companyId!==data.companyId||!Number.isSafeInteger(data.stateRevision)||data.stateRevision!==state._revision)throw Error("Empresa ou revisão alterada. Atualize antes de gerar.");
 if(!note(data.draftId,1,160)||!note(data.reviewId,1,160)||!note(data.reason,12,240)||data.confirmed!==true||!operation(operationId)||!note(actor,1,160)||!Number.isFinite(Date.parse(now)))throw Error("Confirme a geração e informe o motivo.");
 const modules=state.moduleRecords||{},activations=asRows(modules[PRIVATE_PLAN_ACTIVATION_MODULE]);
 const plan=planGenerationPreview(state,data.draftId,day(now)),review=plan.review;
 if(data.contractId!==plan.contractId||data.customerId!==plan.customerId||data.draftVersion!==plan.draftVersion||data.totalCents!==plan.totalCents)throw Error("Dados do plano alterados. Confira novamente.");
 if(activations.some(a=>key(a.contractId)===key(plan.contractId)||a.draftId===plan.draftId||a.id==="MAN-ACT-"+operationId))throw Error("Este plano já possui ativação. Consulte o histórico.");
 if(plan.blockers.length)throw Error(plan.blockers.join(" "));
 if(!review||review.id!==data.reviewId||!planApprovalEvidence.some(e=>e===review.evidence)||!note(review.reference,4,100)||!note(review.reason,12,240)||!note(review.reviewedBy,1,160)||!Number.isFinite(Date.parse(String(review.reviewedAt)))||Date.parse(String(review.reviewedAt))>Date.parse(now))throw Error("Conferência de aceite não localizada ou inválida.");
 const {review:_review,...snapshot}=plan;void _review;
 if(!sameOptionImport(review.snapshot,snapshot))throw Error("A conferência não corresponde aos dados atuais; registre uma nova revisão do plano.");
 if(plan.otherPlans&&(!review.pmocReviewed||data.pmocReviewed!==true))throw Error("Confira novamente os planos PMOC do cliente.");
 const customer=asRows(state.customers).find(c=>c.id===plan.customerId)!;
 if(/inativ|cancelad|bloquead/i.test(String(customer.status??""))||/bloquead/i.test(String(customer.financialStatus??"")))throw Error("Cliente bloqueado ou inativo. Confira o cadastro antes de ativar.");
 const closed=closedThrough(modules);
 if(plan.titleRows.some(t=>isLockedDate(t.dueDate,closed)))throw Error("Há vencimentos em período financeiro fechado.");
 const activationId="MAN-ACT-"+operationId;
 const orders=asRows(state.serviceOrders),ids=new Set(orders.map(o=>key(o.id)));
 const largest=Math.max(15499,...orders.map(o=>{const m=/^#OS-(\d{1,12})$/i.exec(String(o.id));return m?Number(m[1]):0;}));
 if(!Number.isSafeInteger(largest)||largest+2>=1e12)throw Error("Numeração de OS exige conferência.");
 const titles=plan.titleRows.map(t=>({id:t.reference,name:"Conta a receber • "+plan.contractId+" • "+t.number+"/12",client:plan.customerName,customerId:plan.customerId,contractId:plan.contractId,privateMaintenancePlanId:plan.contractId,privateMaintenanceDraftId:plan.draftId,privateMaintenanceActivationId:activationId,sourceType:"Contrato recorrente",sourceId:plan.contractId,category:"Contrato privado de manutenção",transactionType:"Receber",status:"Em aberto",value:t.amountCents/100,settledValue:0,date:t.dueDate,dueDate:t.dueDate,competenceDate:t.dueDate,installmentNumber:t.number,installmentCount:12,createdAt:now,createdBy:actor}));
 const visits=plan.visitRows.map((v,i)=>{
  const id="#OS-"+String(largest+i+1).padStart(5,"0");
  if(ids.has(key(id)))throw Error("Numeração de OS alterada.");
  return {id,client:plan.customerName,customerId:plan.customerId,contractId:plan.contractId,privateMaintenancePlanId:plan.contractId,privateMaintenanceDraftId:plan.draftId,privateMaintenanceActivationId:activationId,privateMaintenanceVisitKey:v.reference,privateMaintenanceTargetDate:v.targetDate,privateMaintenanceScope:v.scope,privateMaintenanceEquipmentCount:v.equipmentCount,service:v.service+" • "+v.scope+" ("+v.equipmentCount+" equipamento(s))",serviceType:v.service,unit:"",address:"",date:"",time:"",tech:"",status:"Rascunho",tone:"blue",avatar:plan.customerName.split(/\s+/).slice(0,2).map(x=>x[0]).join(""),total:0,noCharge:true,noChargeReason:"Visita inclusa no contrato anual "+plan.contractId+". Cobrança pelas mensalidades.",catalogItems:[],npsEnabled:false,whatsappUpdatesEnabled:false,whatsappAppointmentReminderEnabled:false,whatsappStatusUpdatesEnabled:false,reminderEnabled:false};
 });
 const activation={id:activationId,operationId,draftId:plan.draftId,draftVersion:plan.draftVersion,reviewId:review.id,contractId:plan.contractId,customerId:plan.customerId,customerName:plan.customerName,status:"Ativo",totalCents:plan.totalCents,activatedAt:now,activatedBy:actor,reason:data.reason,snapshot,pmocReviewed:data.pmocReviewed===true,titleIds:titles.map(t=>t.id),visitIds:visits.map(v=>v.id),titles:titles.map(t=>Object.fromEntries(identityFields.map(k=>[k,(t as Row)[k]]).filter(([,v])=>v!==undefined))),visits:visits.map(v=>Object.fromEntries(visitFields.map(k=>[k,(v as Row)[k]]).filter(([,x])=>x!==undefined)))};
 return {activation,titles,visits};
}
/** Reconfirm exact immutable linked identities independently of later payments/execution. */
export function confirmPrivateGeneration(state:State,activationId:string,contractId:unknown,draftId:unknown,totalCents:unknown,reviewId:unknown){
 const found=asRows(state.moduleRecords?.[PRIVATE_PLAN_ACTIVATION_MODULE]).filter(a=>a.id===activationId);
 if(found.length!==1)return false;const a=found[0],titles=asRows(a.titles),visits=asRows(a.visits);
 if(a.status!=="Ativo"||a.contractId!==contractId||a.draftId!==draftId||a.totalCents!==totalCents||a.reviewId!==reviewId||titles.length!==12||visits.length!==2||new Set(titles.map(t=>t.id)).size!==12||new Set(visits.map(v=>v.id)).size!==2||!sameOptionImport(a.titleIds,titles.map(t=>t.id))||!sameOptionImport(a.visitIds,visits.map(v=>v.id)))return false;
 return titles.every(t=>{const rows=asRows(state.moduleRecords?.Financeiro).filter(row=>row.id===t.id);return rows.length===1&&identity(rows[0],t,identityFields);})&&visits.every(v=>{const rows=asRows(state.serviceOrders).filter(row=>row.id===v.id);return rows.length===1&&identity(rows[0],v,visitFields);});
}
const linked=(row:Row)=>row.privateMaintenancePlanId!==undefined||row.privateMaintenanceActivationId!==undefined||row.privateMaintenanceDraftId!==undefined||row.privateMaintenanceVisitKey!==undefined||row.privateMaintenanceTargetDate!==undefined;
export function protectPrivateGeneration(previous:State,incoming:State,approved?:PrivateGeneration,now=new Date().toISOString()){
 const oldModules=previous.moduleRecords||{},modules=incoming.moduleRecords||{},plans=asRows(oldModules[PRIVATE_PLAN_MODULE]),activations=asRows(oldModules[PRIVATE_PLAN_ACTIVATION_MODULE]);
 const oldTitles=asRows(oldModules.Financeiro),oldOrders=asRows(previous.serviceOrders),incomingTitles=asRows(modules.Financeiro),incomingOrders=asRows(incoming.serviceOrders);
 const linkedOrderIds=new Set(activations.flatMap(a=>asRows(a.visits).map(v=>key(v.id))));
 for(const title of incomingTitles)if(linkedOrderIds.has(key(title.serviceOrderId)))throw Error("Visitas inclusas no plano não geram cobranças avulsas.");
 for(const [after,before,kind] of [[incomingTitles,oldTitles,"title"],[incomingOrders,oldOrders,"visit"]] as const){
  for(const row of after){
   const prior=before.find(r=>r.id===row.id);
   if(prior&&sameOptionImport(prior,row))continue;
   const matchingActivations=activations.filter(a=>asRows(kind==="title"?a.titles:a.visits).some(item=>item.id===row.id));
   const entries=matchingActivations.flatMap(a=>asRows(kind==="title"?a.titles:a.visits)).filter(item=>item.id===row.id);
   if(entries.length){
    if(entries.length!==1||!prior||!identity(row,entries[0],kind==="title"?identityFields:visitFields))throw Error("Preserve o vínculo e as condições do plano anual.");
    if(kind==="visit"){
     if(Number(row.nfseValue||0)!==0||row.whatsappUpdatesEnabled===true||row.whatsappAppointmentReminderEnabled===true||row.whatsappStatusUpdatesEnabled===true||row.reminderEnabled===true||row.npsEnabled===true)throw Error("Visita do plano: cobrança avulsa e automações exigem operação própria.");
     if(prior.status==="Rascunho"&&!["Rascunho","Agendada","Cancelada","Cancelado"].includes(String(row.status)))throw Error("Programe a visita antes de iniciar ou concluir a OS.");
     if(!["Rascunho","Cancelada","Cancelado"].includes(String(row.status))){
      // A draft may become an appointment only with real, known schedule.
      const scheduleChanged=prior.status==="Rascunho"||["date","time","tech","employeeId","techId","estimatedDurationMinutes"].some(k=>!sameOptionImport(prior[k],row[k]));
      if(scheduleChanged){
       const employee=asRows(modules.Funcionários).filter(e=>String(e.id)===String(row.employeeId||row.techId||"")||!row.employeeId&&!row.techId&&key(e.name)===key(row.tech)&&!!key(row.tech));
       if(typeof row.date!=="string"||!validAgendaDate(row.date)||typeof row.time!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(row.time)||employee.length!==1||!key(row.tech)||key(employee[0].name)!==key(row.tech)||row.employeeId&&row.techId&&row.employeeId!==row.techId||typeof row.address!=="string"||!row.address.trim())throw Error("Confirme data, horário, endereço e técnico cadastrado para programar a visita.");
       if(prior.status==="Rascunho"&&row.date<day(now))throw Error("Não programe a visita em data passada.");
       const snapshot=matchingActivations[0]?.snapshot as Row|undefined;
       if(!snapshot||typeof snapshot.startDate!=="string"||typeof snapshot.endDate!=="string"||row.date<snapshot.startDate||row.date>snapshot.endDate)throw Error("A data precisa estar dentro da vigência do plano anual.");
       const duration=Number(row.estimatedDurationMinutes||120);
       if(!Number.isSafeInteger(duration)||duration<1||duration>1440)throw Error("Informe duração válida.");
       const issue=employeeScheduleProblem(employee[0],row.date,row.time,duration,true);if(issue)throw Error(issue);
      }
     }
    }
    continue;
   }
   const proposed=kind==="title"?approved?.titles:approved?.visits;
   if(!prior&&proposed?.some(item=>sameOptionImport(item,row)))continue;
   if(linked(row)||linked(prior||{})||[row.id,row.contractId,row.privateMaintenancePlanId,row.maintenancePlanId,row.sourceId,prior?.contractId].some(value=>privatePlanReserved(plans,value))||plans.some(p=>key(row.id).startsWith("FIN-CTR-"+key(p.contractId)+"-")||key(row.privateMaintenanceVisitKey).startsWith("MAN-VISITA-"+key(p.contractId)+"-")))throw Error("Identificador reservado por rascunho de plano privado. Confira o plano antes de gerar vínculos.");
  }
 }
 for(const activation of activations)if(!confirmPrivateGeneration(incoming,String(activation.id),activation.contractId,activation.draftId,activation.totalCents,activation.reviewId))throw Error("Preserve os 12 títulos e as duas visitas do plano anual no histórico.");
}
