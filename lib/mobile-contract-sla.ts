import {FieldSupportError} from "./field-support-error.ts";
import {financeDay} from "./automation-finance-overview.ts";
import {computeSlaDue,validSlaPolicy,type SlaPolicy} from "./contract-sla-policy.ts";
type Row=Record<string,unknown>;

type Command={date?:string;time?:string;reason?:string;policy?:SlaPolicy};
type Sla={dueAt:string;reference:string;recordedBy:string;recordedAt:string;policy?:SlaPolicy&{startAt:string}};
const who=(v:string)=>v.trim().toLowerCase();
export function readContractSla(value:unknown):Sla|null{
 const r=value as Sla|undefined;
 return r&&typeof r.dueAt==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(r.dueAt)&&Number.isFinite(Date.parse(r.dueAt))&&new Date(r.dueAt).toISOString()===r.dueAt&&typeof r.reference==="string"&&!!r.reference.trim()&&typeof r.recordedBy==="string"&&!!r.recordedBy.trim()&&typeof r.recordedAt==="string"?r:null;
}
export function applyMobileContractSla(order:Row,command:Command,actor:string,manager:boolean,now:string){
 if(!manager)throw new FieldSupportError("Prazo contratual exige gestão autorizada.",403);
 const next={...order},reason=typeof command.reason==="string"?command.reason.trim():"";
 if(!who(actor)||reason.length<10||reason.length>1000)throw new FieldSupportError("Informe a referência contratual com 10 a 1000 caracteres.");
  if(!validSlaPolicy(command.policy))throw new FieldSupportError("Confira o prazo (1 a 2160 horas), a contagem, os feriados locais e as datas da pausa.");
  let startAt=now;
  if(command.date!==undefined||command.time!==undefined){
   if(!financeDay(command.date)||typeof command.time!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(command.time))throw new FieldSupportError("Informe data e hora de abertura em UTC−03:00.");
   startAt=new Date(command.date+"T"+command.time+":00-03:00").toISOString();
   if(Date.parse(startAt)>Date.parse(now)+300000)throw new FieldSupportError("A abertura não pode estar no futuro.");
  }
  const {hours,calendar,localHolidays,pause}=command.policy;
  if(pause&&(Date.parse(pause.startAt)<Date.parse(startAt)||Date.parse(pause.endAt)>Date.parse(now))){
   throw new FieldSupportError("A pausa precisa começar após a abertura do chamado e já deve estar encerrada.");
  }
  const policy:SlaPolicy={hours,calendar,...(localHolidays?.length?{localHolidays:[...localHolidays].sort()}:{}),
   ...(pause?{pause:{startAt:pause.startAt,endAt:pause.endAt}}:{})};
  const prior=readContractSla(order.fieldContractSla),history=Array.isArray(order.fieldSlaHistory)?[...order.fieldSlaHistory]:[];
  if(prior){if(history.length>=30)throw new FieldSupportError("Limite de revisões de SLA atingido.",409);history.push(prior);}
  let dueAt:string;
  try{dueAt=computeSlaDue(startAt,policy);}catch{throw new FieldSupportError("Não foi possível calcular o prazo com o calendário e a pausa informados.");}
  next.fieldContractSla={dueAt,reference:reason,recordedBy:who(actor),recordedAt:now,policy:{...policy,startAt}};next.fieldSlaHistory=history;

 next.fieldVersion=Number(order.fieldVersion||0)+1;
 next.updatedAt=now;
 return next;
}
