import {ORDER_MEDIA_URL} from "./order-media-store.ts";
import {createHash} from "node:crypto";
import {FieldSupportError} from "./field-support.ts";
type Row=Record<string,unknown>;
type Review={status:"pending"|"accepted"|"returned";requestedBy:string;requestedAt:string;evidenceHash:string;decidedBy?:string;decidedAt?:string;reason?:string};
function stable(v:unknown):unknown{
 if(Array.isArray(v))return v.map(stable);
 if(v&&typeof v==="object")return Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,stable(x)]));
 return v;
}
// Moving a photo from the database to private blob storage does not change the evidence.
function photoIdentity(value:unknown):unknown{
 if(Array.isArray(value))return value.map(photoIdentity);
 if(value&&typeof value==="object")return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,photoIdentity(item)]));
 if(typeof value!=="string")return value;
 const ref=ORDER_MEDIA_URL.exec(value);
 if(ref)return `photo:${ref[1]}.${ref[2]}`;
 const data=/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(value);
 if(!data)return value;
 const sha=createHash("sha256").update(Buffer.from(data[2],"base64")).digest("hex");
 return `photo:${sha}.${data[1]==="jpeg"?"jpg":data[1]}`;
}
export function completionEvidenceHash(order:Row){
 const keys=["id","customerId","client","unit","roomId","sectorId","unitId","structureId","service","serviceType","employeeId","techId","tech","checkInAt","fieldAttendancePaused","equipmentId","equipmentIds","diagnosis","executedService","fieldObservations","fieldMeasurements","mobileChecklist","photos","customerSignature","customerSignatureName","equipmentLabelAbsent","equipmentLabelAbsentReason","catalogItems","fieldExceptions","fieldIncidents","equipmentWork","appliedMaterials","appliedServices","checkInGps","photoBefore","photoAfter"];
 return createHash("sha256").update(JSON.stringify(stable(Object.fromEntries(keys.map(k=>[k,["photos","equipmentWork","photoBefore","photoAfter"].includes(k)?photoIdentity(order[k]??null):order[k]??null]))))).digest("hex");
}
const who=(v:unknown)=>typeof v==="string"?v.trim().toLowerCase():"";
function hasOpenIncident(order:Row){
 const items=order.fieldIncidents;
 return items!==undefined&&(!Array.isArray(items)||items.some(i=>!i||i.status!=="resolved"||!who(i.resolvedBy)||who(i.resolvedBy)===who(i.reportedBy)||typeof i.resolution!=="string"||i.resolution.trim().length<10||!Number.isFinite(Date.parse(i.resolvedAt))));
}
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
