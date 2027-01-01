import {PRIVATE_PLAN_LIFECYCLE_MODULE,privatePlanLifecycleSnapshot} from "./private-maintenance-lifecycle.ts";
import {sameOptionImport} from "./budget-option-import.ts";
import {validAgendaDate} from "./agenda-calendar.ts";
type Row=Record<string,unknown>;
type State={serviceOrders?:Row[];moduleRecords?:Record<string,Row[]>};
const text=(v:unknown)=>typeof v==="string"?v:"";
const dateAfter=(day:string)=>{const d=new Date(day+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10);};
export function previewPrivatePlanDecision(state:State,activationId:string,intent:"Cancelamento"|"Renovação",effectiveDate:string,today:string){
 if(!["Cancelamento","Renovação"].includes(intent))throw Error("Selecione cancelamento ou renovação.");
 if(!validAgendaDate(today)||!validAgendaDate(effectiveDate)||effectiveDate<today)throw Error("Informe uma data atual ou futura para a simulação.");
 const snapshot=privatePlanLifecycleSnapshot(state,activationId);
 const records=(state.moduleRecords?.[PRIVATE_PLAN_LIFECYCLE_MODULE]||[]).filter(r=>r.activationId===activationId);
 const review=records.at(-1);
 if(!review||review.status!=="Conferido — sem alteração"||review.intent!==intent||typeof review.id!=="string"||!sameOptionImport(review.snapshot,snapshot))throw Error("A última conferência deve corresponder à intenção e à situação atual. Registre nova revisão.");
 const nextStart=dateAfter(snapshot.endDate);
 if(intent==="Cancelamento"&&(effectiveDate<snapshot.startDate||effectiveDate>snapshot.endDate))throw Error("A data simulada de cancelamento precisa estar dentro da vigência.");
 if(intent==="Renovação"&&effectiveDate<nextStart)throw Error("A nova vigência não pode sobrepor o plano atual.");
 const titles=snapshot.titles.map(t=>{
  let disposition="Preservar histórico",reason="Renovação não altera as mensalidades atuais.";
  if(intent==="Cancelamento"){
   if(t.situation==="Cancelada")reason="Título já cancelado; manter histórico.";
   else if(t.settledCents>0||t.settlementIds.length||t.reversalIds.length)reason="Título possui baixa ou estorno; revisão financeira individual, sem alteração.";
   else if(t.dueDate<=effectiveDate)reason="Vencimento anterior ou igual à data simulada; conferir obrigação contratual.";
   else {disposition="Avaliar cobrança futura";reason="Vencimento posterior, sem histórico de baixa; depende de contrato, aceite e decisão financeira.";}
  }
  return {...t,disposition,reason};
 });
 const visits=snapshot.visits.map(v=>{
  let disposition="Preservar histórico",reason="Renovação não altera visitas do plano atual.";
  if(intent==="Cancelamento"){
   const row=state.serviceOrders?.find(o=>o.id===v.id)||{};
   const execution=!!(v.checkInAt||v.checkOutAt||row.completedAt||row.startedAt||row.signature||row.customerSignature||row.signedAt||row.executionStartedAt||row.executionFinishedAt);
   if(execution||/conclu|finaliz|cancelad|andamento|execu/i.test(v.status))reason="Visita executada, iniciada ou cancelada; preservar histórico e evidências.";
   else if(v.status==="Rascunho"&&!v.date&&!v.time&&!v.tech&&v.targetDate>effectiveDate){disposition="Avaliar visita futura";reason="Rascunho sem programação confirmada; verificar obrigação e materiais.";}
   else if(v.status==="Agendada"&&validAgendaDate(v.date)&&v.date>effectiveDate&&v.time&&v.tech){disposition="Conferir agenda";reason="Horário já confirmado; avaliar técnico, cliente e reserva antes de qualquer decisão.";}
   else reason="Visita anterior, na data da decisão ou com situação inconclusiva; conferir individualmente.";
  }
  return {...v,disposition,reason};
 });
 const futureOpenCents=titles.filter(t=>t.disposition==="Avaliar cobrança futura").reduce((sum,t)=>sum+t.openCents,0);
 return {simulation:true as const,persisted:false as const,reviewId:text(review.id),intent,effectiveDate,nextStart,snapshot,titles,visits,futureOpenCents,protectedOpenCents:snapshot.openCents-futureOpenCents,blockers:[
  "Conferir contrato, aceite do cliente, competência, condições de cobrança e eventuais obrigações.",
  "Nenhuma parcela, pagamento, OS, estoque ou vigência será alterado nesta prévia.",
  intent==="Renovação"?"Um novo plano exige preço, escopo, identificador e aceite novos; o plano anterior permanece no histórico.":"A decisão de cancelamento exige uma operação específica e confirmada; não há estorno automático."
 ]};
}
