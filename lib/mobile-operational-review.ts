import {FieldSupportError} from "./field-support-error.ts";
import {financeDay} from "./automation-finance-overview.ts";
import {computeSlaDue,validSlaPolicy,type SlaPolicy} from "./contract-sla-policy.ts";
type Row=Record<string,unknown>;
type Command={action:string;requestId:string;date?:string;time?:string;reason?:string;targetId?:string;policy?:SlaPolicy};
export const operationalReviewActions=["record-contract-sla","apply-sla-policy","report-incident","resolve-incident"];
type Sla={dueAt:string;reference:string;recordedBy:string;recordedAt:string;policy?:SlaPolicy&{startAt:string}};
type Incident={id:string;description:string;status:"open"|"resolved";reportedBy:string;reportedAt:string;resolvedBy?:string;resolvedAt?:string;resolution?:string};
const who=(v:string)=>v.trim().toLowerCase();
export function readContractSla(value:unknown):Sla|null{
 const r=value as Sla|undefined;
 return r&&typeof r.dueAt==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(r.dueAt)&&Number.isFinite(Date.parse(r.dueAt))&&new Date(r.dueAt).toISOString()===r.dueAt&&typeof r.reference==="string"&&!!r.reference.trim()&&typeof r.recordedBy==="string"&&!!r.recordedBy.trim()&&typeof r.recordedAt==="string"?r:null;
}
export function incidentRows(value:unknown):Incident[]{
 return Array.isArray(value)?value.filter((i):i is Incident=>!!i&&typeof i==="object"&&typeof i.id==="string"&&typeof i.description==="string"&&["open","resolved"].includes(i.status)&&typeof i.reportedBy==="string"&&typeof i.reportedAt==="string"):[];
}
// Missing history is compatible with older OS records; malformed or ambiguous
// history must never be treated as proof that all incidents were resolved.
export function hasOpenIncident(order:Row){
 const raw=order.fieldIncidents;
 if(raw===undefined)return false;
 if(!Array.isArray(raw))return true;
 const rows=incidentRows(raw);
 if(rows.length!==raw.length||new Set(rows.map(i=>i.id)).size!==rows.length)return true;
 return rows.some(i=>i.status==="open"||!i.id.trim()||!who(i.reportedBy)||
  typeof i.resolvedBy!=="string"||!who(i.resolvedBy)||who(i.resolvedBy)===who(i.reportedBy)||
  typeof i.resolution!=="string"||i.resolution.trim().length<10||
  typeof i.resolvedAt!=="string"||!Number.isFinite(Date.parse(i.resolvedAt))||
  !Number.isFinite(Date.parse(i.reportedAt))||Date.parse(i.resolvedAt)<Date.parse(i.reportedAt));
}
export function applyOperationalReview(order:Row,command:Command,actor:string,manager:boolean,now:string){
 const next={...order},reason=typeof command.reason==="string"?command.reason.trim():"";
 if(!who(actor)||reason.length<10||reason.length>1000)throw new FieldSupportError("Informe justificativa ou descrição de 10 a 1000 caracteres.");
 if(command.action==="record-contract-sla"){
  if(!manager)throw new FieldSupportError("Prazo contratual exige gestão autorizada.",403);
  if(!financeDay(command.date)||typeof command.time!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(command.time))throw new FieldSupportError("Informe data e hora do prazo em UTC−03:00.");
  const prior=readContractSla(order.fieldContractSla),history=Array.isArray(order.fieldSlaHistory)?[...order.fieldSlaHistory]:[];
  if(prior){if(history.length>=30)throw new FieldSupportError("Limite de revisões de SLA atingido.",409);history.push(prior);}
  next.fieldContractSla={dueAt:new Date(command.date+"T"+command.time+":00-03:00").toISOString(),reference:reason,recordedBy:who(actor),recordedAt:now};next.fieldSlaHistory=history;
 }else if(command.action==="apply-sla-policy"){
  if(!manager)throw new FieldSupportError("Prazo contratual exige gestão autorizada.",403);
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
 }else if(command.action==="report-incident"||command.action==="resolve-incident"){
  const raw=order.fieldIncidents,incidents=incidentRows(raw).map(i=>({...i}));
  if(raw!==undefined&&(!Array.isArray(raw)||raw.length!==incidents.length)||new Set(incidents.map(i=>i.id)).size!==incidents.length)throw new FieldSupportError("Histórico de incidentes inválido. Solicite conferência.",409);
  if(command.action==="report-incident"){
   if(incidents.length>=50||incidents.some(i=>i.id===command.requestId))throw new FieldSupportError("Limite ou identificador de incidente repetido.",409);
   incidents.push({id:command.requestId,description:reason,status:"open",reportedBy:who(actor),reportedAt:now});
  }else{
   if(!manager)throw new FieldSupportError("Encerramento de incidente exige supervisor autorizado.",403);
   const i=incidents.find(i=>i.id===command.targetId&&i.status==="open");if(!i||who(i.reportedBy)===who(actor))throw new FieldSupportError("Incidente aberto e outro responsável são necessários.",409);
   Object.assign(i,{status:"resolved",resolvedBy:who(actor),resolvedAt:now,resolution:reason});
  }
  next.fieldIncidents=incidents;
 }else throw new FieldSupportError("Ação inválida.");
 next.fieldVersion=Number(order.fieldVersion||0)+1;next.updatedAt=now;return next;
}
export function contractualSlaState(order:Row,now:string){
 if(!order.fieldContractSla)return {state:"missing",dueAt:null,reference:null};
 const s=readContractSla(order.fieldContractSla),current=Date.parse(now);
 if(!s||!Number.isFinite(current))return {state:"review",dueAt:null,reference:null};
 const due=Date.parse(s.dueAt),status=String(order.status??"");
 if(/cancelad/i.test(status))return {state:"cancelled",dueAt:s.dueAt,reference:s.reference};
 if(/conclu[ií]d|finalizad|encerrad/i.test(status)){
  const end=typeof order.checkOutAt==="string"?Date.parse(order.checkOutAt):NaN;
  const strict=typeof order.checkOutAt==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(order.checkOutAt)&&Number.isFinite(end)&&new Date(end).toISOString()===order.checkOutAt;
  return {state:!strict||end>current?"review":end>due?"late":"met",dueAt:s.dueAt,reference:s.reference};
 }
 return {state:current>due?"overdue":due-current<=86400000?"due":"scheduled",dueAt:s.dueAt,reference:s.reference,startAt:s.policy?.startAt??null};
}
