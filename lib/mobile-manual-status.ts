import { FieldSupportError } from "./field-support-error.ts";

const waiting = ["Aguardando material", "Aguardando aprovação", "Aguardando retorno"] as const;
const preArrival = ["Aberta","Agendada","Reagendada","Cliente confirmado","Técnico a caminho","Aguardando reagendamento"];
const working = ["Técnico no local","Em atendimento","Em andamento"];
type WorkState = { status?:unknown; checkInAt?:unknown; fieldAttendancePaused?:unknown; checkOutAt?:unknown; manualStatusLocked?:unknown };

export function manualFieldStatusChoices(order:WorkState):string[] {
  const current=String(order.status||"").trim();
  if(order.checkOutAt || order.manualStatusLocked || order.fieldAttendancePaused
     || ![...preArrival,...working,...waiting].some(s=>s===current))return [];
  const offered=order.checkInAt ? [...waiting,"Em andamento"] : ["Aguardando aprovação","Aguardando retorno"];
  return offered.filter(s=>s!==current);
}

export function applyManualFieldStatus<T extends WorkState & {fieldVersion?:unknown;fieldEvents?:unknown}>(
 order:T, input:{status?:unknown;reason?:unknown;requestId:string}, canChange:boolean, actor:string, now:string,
) {
 if(!canChange)throw new FieldSupportError("Seu perfil não pode alterar o status manualmente.",403);
 if(typeof input.status!=="string" || !manualFieldStatusChoices(order).includes(input.status))throw new FieldSupportError("A situação solicitada não está disponível para esta OS.",409);
 const reason=typeof input.reason==="string"?input.reason.trim():"";
 if(reason.length<5||reason.length>500)throw new FieldSupportError("Informe uma justificativa de 5 a 500 caracteres.");
 const events=Array.isArray(order.fieldEvents)?order.fieldEvents:[];
 if(events.length>=200)throw new FieldSupportError("Limite de registros desta OS atingido.",409);
 return {...order,status:input.status,fieldVersion:Number(order.fieldVersion||0)+1,updatedAt:now,fieldEvents:[
   ...events,{id:input.requestId,kind:"manual-status",note:`${order.status} → ${input.status}. Motivo: ${reason}`,createdBy:actor,createdAt:now},
 ]};
}
