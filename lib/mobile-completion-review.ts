import {hasOpenIncident} from "./mobile-operational-review.ts";
import {createHash} from "node:crypto";
import {FieldSupportError} from "./field-support-error.ts";
type Row=Record<string,unknown>;
type Review={status:"pending"|"accepted"|"returned";requestedBy:string;requestedAt:string;evidenceHash:string;decidedBy?:string;decidedAt?:string;reason?:string};
function stable(v:unknown):unknown{
 if(Array.isArray(v))return v.map(stable);
 if(v&&typeof v==="object")return Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,stable(x)]));
 return v;
}
export function completionEvidenceHash(order:Row){
 const keys=["id","customerId","client","unit","roomId","sectorId","unitId","structureId","service","serviceType","employeeId","techId","tech","checkInAt","fieldAttendancePaused","equipmentId","equipmentIds","diagnosis","executedService","fieldObservations","fieldMeasurements","mobileChecklist","photos","customerSignature","customerSignatureName","equipmentLabelAbsent","equipmentLabelAbsentReason","catalogItems","fieldExceptions","fieldIncidents","equipmentWork"];
 return createHash("sha256").update(JSON.stringify(stable(Object.fromEntries(keys.map(k=>[k,order[k]??null]))))).digest("hex");
}
const who=(v:unknown)=>typeof v==="string"?v.trim().toLowerCase():"";
export function completionReview(order:Row):Review|null{
 const r=order.fieldCompletionReview as Review|undefined;
 return r&&["pending","accepted","returned"].includes(r.status)&&!!who(r.requestedBy)&&typeof r.requestedAt==="string"&&/^[0-9a-f]{64}$/.test(r.evidenceHash)?r:null;
}
export function requestCompletionReview(order:Row,actor:string,now:string){
 if(!who(actor))throw new FieldSupportError("Autor não identificado.",403);
 return {status:"pending" as const,requestedBy:who(actor),requestedAt:now,evidenceHash:completionEvidenceHash(order)};
}
export function decideCompletionReview(order:Row,actor:string,approved:boolean,reason:unknown,now:string){
 const r=completionReview(order);
 if(!r||r.status!=="pending"||!who(actor)||who(actor)===who(r.requestedBy))throw new FieldSupportError("A decisão exige outro supervisor e uma revisão pendente.",403);
 if(typeof reason!=="string"||reason.trim().length<10||reason.length>1000)throw new FieldSupportError("Informe uma justificativa de 10 a 1000 caracteres.");
 if(approved&&hasOpenIncident(order))throw new FieldSupportError("Resolva as ocorrências registradas antes de aceitar a conferência.",409);
 if(approved&&r.evidenceHash!==completionEvidenceHash(order))throw new FieldSupportError("Evidências alteradas. Devolva para nova revisão.",409);
 return {...r,status:approved?"accepted" as const:"returned" as const,decidedBy:who(actor),decidedAt:now,reason:reason.trim()};
}
export function assertCompletionReview(order:Row,next:Row){
 if(hasOpenIncident(order)||hasOpenIncident(next))throw new FieldSupportError("Resolva ou confira o histórico de incidentes antes de concluir a OS.",409);
 if(order.fieldCompletionReviewRequired!==true&&order.fieldCompletionReview==null)return;
 const r=completionReview(order);
 if(hasOpenIncident(next)||!r||r.status!=="accepted"||!who(r.decidedBy)||who(r.decidedBy)===who(r.requestedBy)||!r.decidedAt||r.evidenceHash!==completionEvidenceHash(order)||r.evidenceHash!==completionEvidenceHash(next))throw new FieldSupportError("A conclusão supervisionada exige aprovação independente das evidências atuais.",409);
}
