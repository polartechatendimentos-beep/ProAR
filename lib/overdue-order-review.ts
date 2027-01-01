import {agendaToday, validAgendaDate} from "./agenda-calendar.ts";
import {matchesServiceOrderFilter, serviceOrderStage} from "./dashboard-order-filters.ts";
export type OverdueReviewOrder={id:string;client:string;customerId?:string;service?:string;date:string;time?:string;status:string;tech:string;employeeId?:string;techId?:string;address?:string;checkInAt?:string;checkOutAt?:string;photoBefore?:string;photoAfter?:string;clientSignature?:string;technicianSignature?:string;changeReason?:string;certameId?:string;contractId?:string;nfseNumber?:string;nfseStatus?:string;fieldVersion?:number;executedService?:string;diagnosis?:string;photos?:Record<string,string[]>;assistance?:{arrivalAt?:string;entryPhotos?:string[];exitPhotos?:string[]};pmocExecutions?:unknown[];total?:number;nfseValue?:number;fieldBilling?:unknown;timeline?:{status:string;createdAt:string}[]};
export type ReviewCategory="Conferir execução"|"Dados incompletos"|"Conferir agendamento";
const clean=(value:unknown)=>String(value??"").trim();
const norm=(value:unknown)=>clean(value).normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();
export function overdueReviewEvidence(order:OverdueReviewOrder){
 const evidence=[order.checkInAt&&"Check-in",order.checkOutAt&&"Check-out",order.photoBefore&&"Foto inicial",order.photoAfter&&"Foto final",order.clientSignature&&"Assinatura do cliente",order.technicianSignature&&"Assinatura do técnico"].filter(Boolean) as string[];
 if(serviceOrderStage(order)==="Em andamento")evidence.push("Em andamento");
 if(clean(order.executedService)||clean(order.diagnosis))evidence.push("Relato técnico");
 if(Object.values(order.photos||{}).some(value=>Array.isArray(value)&&value.length)||order.assistance?.entryPhotos?.length||order.assistance?.exitPhotos?.length)evidence.push("Fotos registradas");
 if(order.assistance?.arrivalAt||order.pmocExecutions?.length||order.fieldBilling)evidence.push("Registro de atendimento");
 if(Array.isArray(order.timeline)&&order.timeline.some(event=>/concluid|finalizad|check.?in|check.?out|em andamento|execucao/.test(norm(event.status))))evidence.push("Histórico de execução");
 if(order.certameId||order.contractId)evidence.push("Contrato/licitação");
 if(order.nfseNumber||order.nfseStatus&& !/^nao emitida$/.test(norm(order.nfseStatus)))evidence.push("Registro fiscal");
 const missing=[!clean(order.client)&&"Cliente",!clean(order.service)&&"Serviço",(!clean(order.tech)||/^(sem tecnico|tecnico a definir|nao definido|a definir|nenhum|nao informado|-|—)$/.test(norm(order.tech)))&&"Técnico",!validAgendaDate(clean(order.date))&&"Data",!/^([01]\d|2[0-3]):[0-5]\d$/.test(clean(order.time))&&"Horário",!clean(order.address)&&"Endereço"].filter(Boolean) as string[];
 const category:ReviewCategory=evidence.length?"Conferir execução":missing.length?"Dados incompletos":"Conferir agendamento";
 // Neither absence nor presence of evidence proves execution or customer's consent.
 const canWait=category==="Conferir agendamento"&&/^(agendada|reagendada|pendente|aberta|em aberto|programada)$/.test(norm(order.status));
 return {category,evidence,missing,canWait};
}
export function overdueReviewSnapshot(order:OverdueReviewOrder){
 const info=overdueReviewEvidence(order);
 return JSON.stringify([order.id,order.customerId,order.client,order.service,order.date,order.time,order.tech,order.employeeId,order.techId,order.address,order.status,order.checkInAt,order.checkOutAt,order.fieldVersion,order.changeReason,order.certameId,order.contractId,order.nfseNumber,order.nfseStatus,order.total,order.nfseValue,info.evidence,info.missing]);
}
export type OverdueWaitRequest={rows:{id:string;snapshot:string}[];reason:string;confirmed:boolean};
export function prepareOverdueWait<T extends OverdueReviewOrder>(orders:readonly T[], request:OverdueWaitRequest, now=new Date()):{ok:true;changed:T[]}|{ok:false;error:string}{
 const reason=clean(request.reason);
 if(!request.confirmed||reason.length<10||reason.length>200)return {ok:false,error:"Confirme o motivo real e a seleção antes de registrar a espera."};
 const today=agendaToday(now);
 if(!request.rows.length||request.rows.length>100||new Set(request.rows.map(row=>row.id)).size!==request.rows.length)return {ok:false,error:"Selecione de 1 a 100 OS distintas."};
 const changed:T[]=[];
 for(const selected of request.rows){
  const found=orders.filter(order=>order.id===selected.id);
  if(found.length!==1)return {ok:false,error:"Uma OS não foi localizada de forma única. Atualize a revisão."};
  const order=found[0];
  if(!matchesServiceOrderFilter(order,"Atrasadas",today)||!overdueReviewEvidence(order).canWait||overdueReviewSnapshot(order)!==selected.snapshot)return {ok:false,error:`A OS ${order.id} mudou ou exige revisão individual. Nenhuma OS foi preparada.`};
  changed.push({...order,status:"Aguardando retorno",changeReason:reason});
 }
 return {ok:true,changed};
}
