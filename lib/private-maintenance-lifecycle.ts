import {PRIVATE_PLAN_ACTIVATION_MODULE,confirmPrivateGeneration} from "./private-maintenance-generation.ts";
import {sameOptionImport} from "./budget-option-import.ts";
import {validAgendaDate} from "./agenda-calendar.ts";
type Row=Record<string,unknown>;
type State={_companyId?:unknown;_revision?:unknown;serviceOrders?:Row[];moduleRecords?:Record<string,Row[]>};
export const PRIVATE_PLAN_LIFECYCLE_MODULE="Revisões de vigência de manutenção";
export const lifecycleIntents=["Renovação","Cancelamento"] as const;
export const lifecycleEvidence=["Solicitação do cliente conferida","Contrato ou aditivo conferido","Revisão interna do gestor"] as const;
const list=(v:unknown):Row[]=>Array.isArray(v)?v:[];
const text=(v:unknown)=>typeof v==="string"?v:"";
const note=(v:unknown,min:number,max:number):v is string=>typeof v==="string"&&v===v.trim()&&v.length>=min&&v.length<=max&&!/[\u0000-\u001f]/.test(v);
const cents=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&Number.isSafeInteger(Math.round(v*100))&&Math.abs(v*100-Math.round(v*100))<0.0001?Math.round(v*100):null;
export function privatePlanLifecycleSnapshot(state:State,activationId:string){
 const matches=list(state.moduleRecords?.[PRIVATE_PLAN_ACTIVATION_MODULE]).filter(a=>a.id===activationId);
 if(matches.length!==1)throw Error("Ativação única não localizada.");
 const a=matches[0];
 if(!confirmPrivateGeneration(state,activationId,a.contractId,a.draftId,a.totalCents,a.reviewId))throw Error("Vínculos do plano divergentes. Confira antes de decidir.");
 const original=a.snapshot as Row;
 if(!original||!validAgendaDate(text(original.startDate))||!validAgendaDate(text(original.endDate))||text(original.startDate)>text(original.endDate))throw Error("Vigência não confirmada.");
 const titles=list(a.titles).map(link=>{
  const row=list(state.moduleRecords?.Financeiro).find(r=>r.id===link.id)!;
  const amount=cents(row.value),settled=cents(row.settledValue),history=list(row.settlementHistory),reversals=list(row.reversalHistory);
  const settlementIds=history.map(h=>text(h.id)),reversalIds=reversals.map(h=>text(h.id));
  const reversed=new Set(reversals.map(h=>text(h.settlementId)));
  const proof=history.filter(h=>!reversed.has(text(h.id))).map(h=>cents(h.principal??h.value));
  const status=text(row.status),canceled=/cancelad/i.test(status);
  if(amount===null||amount<=0||settled===null||settled>amount||settlementIds.some(id=>!id)||new Set(settlementIds).size!==settlementIds.length||reversalIds.some(id=>!id)||new Set(reversalIds).size!==reversalIds.length||reversed.size!==reversals.length||[...reversed].some(id=>!settlementIds.includes(id))||proof.some(v=>v===null)||proof.reduce<number>((sum,v)=>sum+(v??0),0)!==settled||canceled&&settled>0)throw Error("Baixas ou saldo de uma mensalidade precisam de conferência.");
  if(!validAgendaDate(text(row.dueDate)))throw Error("Vencimento de mensalidade inválido.");
  const situation=canceled?"Cancelada":settled===amount?"Recebida":settled>0?"Parcial":"Em aberto";
  if(/recebid|pag[ao]/i.test(status)&&!settled||!canceled&&settled===amount&&status!=="Recebida"||!canceled&&settled>0&&settled<amount&&status!=="Recebida parcialmente")throw Error("Situação financeira diverge das baixas registradas.");
  return {id:text(row.id),number:Number(row.installmentNumber),dueDate:text(row.dueDate),amountCents:amount,settledCents:settled,openCents:canceled?0:amount-settled,situation,settlementIds,reversalIds};
 });
 const visits=list(a.visits).map(link=>{
  const row=list(state.serviceOrders).find(r=>r.id===link.id)!;
  return {id:text(row.id),targetDate:text(row.privateMaintenanceTargetDate),status:text(row.status),date:text(row.date),time:text(row.time),tech:text(row.tech),checkInAt:text(row.checkInAt),checkOutAt:text(row.checkOutAt)};
 });
 const totalCents=titles.reduce((sum,t)=>sum+t.amountCents,0),settledCents=titles.reduce((sum,t)=>sum+t.settledCents,0),openCents=titles.reduce((sum,t)=>sum+t.openCents,0);
 if(totalCents!==a.totalCents)throw Error("Total das mensalidades diverge do plano ativado.");
 return {activationId,contractId:text(a.contractId),customerId:text(a.customerId),customerName:text(a.customerName),startDate:text(original.startDate),endDate:text(original.endDate),totalCents,settledCents,openCents,canceledCents:totalCents-settledCents-openCents,titles,visits};
}
export function preparePrivatePlanLifecycleReview(state:State,data:Row,actor:string,now:string,operationId:string){
 if(!note(data.companyId,1,160)||state._companyId!==undefined&&data.companyId!==state._companyId||!Number.isSafeInteger(data.stateRevision)||data.stateRevision!==state._revision)throw Error("Empresa ou revisão alterada. Atualize antes da conferência.");
 if(!note(data.activationId,1,160)||!lifecycleIntents.some(i=>i===data.intent)||!lifecycleEvidence.some(e=>e===data.evidence)||!note(data.reference,4,100)||!note(data.reason,12,240)||data.confirmed!==true||!note(actor,1,160)||!Number.isFinite(Date.parse(now))||!/^[a-zA-Z0-9_-]{8,100}$/.test(operationId))throw Error("Confirme a revisão e informe evidência e motivo.");
 const snapshot=privatePlanLifecycleSnapshot(state,data.activationId);
 if(!sameOptionImport(data.snapshot,snapshot))throw Error("Mensalidades ou visitas mudaram. Confira novamente.");
 const rows=list(state.moduleRecords?.[PRIVATE_PLAN_LIFECYCLE_MODULE]);
 if(rows.some(r=>r.id==="MAN-LIFE-"+operationId))throw Error("Identificador de revisão já utilizado.");
 if(rows.some(r=>r.activationId===data.activationId&&r.intent===data.intent&&r.evidence===data.evidence&&r.reference===data.reference&&r.reason===data.reason&&sameOptionImport(r.snapshot,snapshot)))throw Error("Esta mesma conferência já consta no histórico.");
 return {id:"MAN-LIFE-"+operationId,operationId,activationId:data.activationId,contractId:snapshot.contractId,customerId:snapshot.customerId,status:"Conferido — sem alteração",intent:data.intent,evidence:data.evidence,reference:data.reference,reason:data.reason,reviewedBy:actor,reviewedAt:now,snapshot};
}
