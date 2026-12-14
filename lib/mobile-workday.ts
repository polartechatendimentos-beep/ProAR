import type { WorkRoute } from "./work-routes";
import { FieldSupportError } from "./field-support.ts";
import { assignedToSession, isOpenMobileOrder, type MobileFieldSession } from "./mobile-field.ts";
import { mobileChecklist, checklistProgress } from "./mobile-service-checklists.ts";
import { validateFieldMeasurements, type FieldMeasurements } from "./mobile-report-details.ts";
import { createHash } from "node:crypto";
import {assertCompletionReview,requestCompletionReview} from "./mobile-completion-review.ts";
import {applyMobileEquipmentWork,mobileEquipmentWorkMissing,type EquipmentWorkDraft} from "./mobile-equipment-work.ts";
export function fieldOrderFingerprint(order:Record<string,unknown>){return createHash("sha256").update(JSON.stringify(order)).digest("hex");}

export function technicianRole(role: string) { return /^(tecnico|prestador(?: de servico)?)$/.test(role.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase()); }
export function approvedFieldException(order:Record<string,unknown>,kind:"signature"|"equipment") {
  return Array.isArray(order.fieldExceptions) && order.fieldExceptions.some(item=>item && item.kind===kind && item.status==="Aprovado" && item.decidedBy && item.decidedAt);
}
export function requireActiveJourney(routes: WorkRoute[], now: string) {
  const active=routes.find(route=>route.status === "active" && Date.parse(route.startedAt)<=Date.parse(now) && Date.parse(route.expiresAt)>Date.parse(now));
  if(!active)throw new FieldSupportError("Inicie a jornada ou registre o retorno da pausa antes de atuar na OS.",403);
  return active;
}
export type FieldOrderCommand = { requestId:string; action:"start"|"save"|"finish"|"request-review"; orderId:string; expectedVersion:number; expectedToken?:string; report?:string; diagnosis?:string; observations?:string; measurements?:FieldMeasurements; beforePhotos?:string[]; afterPhotos?:string[]; equipmentLabelPhotos?:string[]; equipmentLabelAbsent?:boolean; equipmentLabelAbsentReason?:string; checklist?:Record<string,boolean>; beforePhoto?:string; afterPhoto?:string; signature?:string; signerName?:string; equipmentIds?:string[]; equipmentWork?:EquipmentWorkDraft; point?:{id:string;capturedAt:string;latitude:number;longitude:number;accuracy:number} };
export function image(value:unknown) {
  if(value == null || value === "")return "";
  if(typeof value !== "string" || value.length > 350000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value))throw new FieldSupportError("Imagem inválida ou maior que o limite de 250 KB.");
  return value;
}
export function eligibleFieldEquipment(order:Record<string,unknown>, equipment:Record<string,unknown>[]) {
  return equipment.filter(item => {
    if (!item.id || /cancelad|inativ/i.test(String(item.status || ""))) return false;
    const sameCustomer = item.customerId ? item.customerId === order.customerId : Boolean(item.client && item.client === order.client);
    const location = item.roomId || item.sectorId || item.unitId || item.structureId;
    return sameCustomer && (!location || [order.roomId,order.sectorId,order.unitId,order.structureId].includes(location));
  });
}
export function applyFieldOrder(order:Record<string,unknown>, command:FieldOrderCommand, session:MobileFieldSession, now:string, equipment:Record<string,unknown>[] = []) {
  if(!assignedToSession(order,session))throw new FieldSupportError("OS não atribuída a este colaborador.",403);
  if(!isOpenMobileOrder(order.status))throw new FieldSupportError("A OS já foi concluída ou cancelada.",409);
  if(Number(order.fieldVersion || 0) !== command.expectedVersion)throw new FieldSupportError("Esta OS foi alterada. Atualize antes de salvar.",409);
  if(command.expectedToken && command.expectedToken !== fieldOrderFingerprint(order))throw new FieldSupportError("Esta OS foi alterada no sistema. Atualize antes de salvar.",409);
  if(!["start","save","finish","request-review"].includes(command.action))throw new FieldSupportError("Ação de OS inválida.");
  const next={...order};
  if(command.equipmentIds !== undefined){
    if(!Array.isArray(command.equipmentIds) || command.equipmentIds.length>20 || command.equipmentIds.some(id=>typeof id!=="string" || !id || id.length>100) || new Set(command.equipmentIds).size!==command.equipmentIds.length)throw new FieldSupportError("Seleção de equipamentos inválida.");
    const existing=Array.isArray(order.equipmentIds)?order.equipmentIds:order.equipmentId?[order.equipmentId]:[];
    const allowed=new Set([...existing,...eligibleFieldEquipment(order,equipment).map(item=>item.id)]);
    if(command.equipmentIds.some(id=>!allowed.has(id)))throw new FieldSupportError("Equipamento não pertence ao cliente e local desta OS.",403);
    next.equipmentIds=command.equipmentIds;
  }
  if(command.report != null)next.executedService=String(command.report).trim().slice(0,8000);
  if(command.diagnosis != null)next.diagnosis=String(command.diagnosis).trim().slice(0,4000);
  if(command.checklist){if(typeof command.checklist !== "object" || Array.isArray(command.checklist))throw new FieldSupportError("Checklist inválido.");next.mobileChecklist=Object.fromEntries(Object.entries(command.checklist).filter(([key,value])=>/^[A-Za-z0-9_-]{1,60}$/.test(key)&&typeof value === "boolean").slice(0,40));}
  if(command.observations!==undefined){if(typeof command.observations!=="string"||command.observations.length>4000)throw new FieldSupportError("Observações devem ter até 4000 caracteres.");next.fieldObservations=command.observations.trim();}
  if(command.measurements!==undefined)next.fieldMeasurements=validateFieldMeasurements(command.measurements);
  const photos={...((order.photos||{}) as Record<string,string[]>)};
  if(command.beforePhoto)photos.before=[image(command.beforePhoto)];
  if(command.afterPhoto)photos.after=[image(command.afterPhoto)];
  for(const [key,values] of [["before",command.beforePhotos],["after",command.afterPhotos],["Etiqueta",command.equipmentLabelPhotos]] as const){if(values!==undefined){if(!Array.isArray(values)||values.length>3||values.some(value=>!value))throw new FieldSupportError("Envie até 3 fotos válidas por etapa.");const existing=Array.isArray(photos[key])?photos[key]:[];const added=values.map(image);if(existing.length+added.length>10)throw new FieldSupportError("Limite de 10 fotos por etapa atingido.");photos[key]=[...existing,...added];}}
  if(command.equipmentLabelAbsent!==undefined){if(typeof command.equipmentLabelAbsent!=="boolean")throw new FieldSupportError("Marcação de etiqueta ausente inválida.");if(command.equipmentLabelAbsent&&photos["Etiqueta"]?.length)throw new FieldSupportError("Já existe foto da etiqueta nesta OS; remova a marcação de etiqueta ausente.");next.equipmentLabelAbsent=command.equipmentLabelAbsent;if(command.equipmentLabelAbsent){next.equipmentLabelAbsentAt=now;next.equipmentLabelAbsentBy=session.displayName||session.username;next.equipmentLabelAbsentReason=String(command.equipmentLabelAbsentReason||"").trim().slice(0,300);}else{delete next.equipmentLabelAbsentAt;delete next.equipmentLabelAbsentBy;delete next.equipmentLabelAbsentReason;}}
  if(command.equipmentLabelPhotos?.length){if(next.equipmentLabelAbsent)throw new FieldSupportError("Remova a marcação de etiqueta ausente para anexar uma foto.");next.equipmentLabelAbsent=false;delete next.equipmentLabelAbsentAt;delete next.equipmentLabelAbsentBy;delete next.equipmentLabelAbsentReason;}
  next.photos=photos;
  const labels=new Map(eligibleFieldEquipment(order,equipment).map(item=>[String(item.id),String(item.name||item.label||item.model||"")]));
  if(command.equipmentWork!==undefined){
    try{Object.assign(next,applyMobileEquipmentWork(next,command.equipmentWork,image,id=>labels.get(id)||""));}
    catch(error){if(error instanceof FieldSupportError)throw error;throw new FieldSupportError(error instanceof Error?error.message:"Checklist por equipamento inválido.");}
  }
  if(command.signature){if(!String(command.signerName||"").trim())throw new FieldSupportError("Identifique quem assinou o aceite.");next.customerSignature=image(command.signature);next.customerSignatureName=String(command.signerName).trim().slice(0,120);next.customerSignatureAt=now;}
  if(command.action === "start"){next.status="Em andamento";next.checkInAt=order.checkInAt||now;}
  if(command.point && command.action === "start")next.checkInGps={latitude:command.point.latitude,longitude:command.point.longitude,accuracy:command.point.accuracy,capturedAt:command.point.capturedAt};
  if(command.point && command.action === "finish")next.checkOutGps={latitude:command.point.latitude,longitude:command.point.longitude,accuracy:command.point.accuracy,capturedAt:command.point.capturedAt};
  if(command.action === "finish" || command.action === "request-review") {
    if(order.fieldAttendancePaused)throw new FieldSupportError("Retome o atendimento pausado antes de concluir.",409);
    const ids=Array.isArray(next.equipmentIds)?next.equipmentIds:next.equipmentId?[next.equipmentId]:[];
    if(!order.checkInAt || !String(next.diagnosis||"").trim() || !String(next.executedService||"").trim() || !photos.before?.length || !photos.after?.length || (!(photos["Etiqueta"]?.length||next.equipmentLabelAbsent===true)) || (!next.customerSignature&&!approvedFieldException(order,"signature")))throw new FieldSupportError("Conclusão exige check-in, diagnóstico, serviço executado, foto da etiqueta (ou marcação de etiqueta ausente), fotos antes/depois e assinatura do cliente. Exceções de assinatura precisam de aprovação do gestor.");
    const checks=next.mobileChecklist as Record<string,boolean>|undefined;
    if(!checks || !checklistProgress(mobileChecklist(String(order.service||"")),{...checks,equipmentLabel:Boolean(photos["Etiqueta"]?.length||next.equipmentLabelAbsent===true),equipment:ids.length>0||approvedFieldException(order,"equipment"),signature:Boolean(next.customerSignature)||approvedFieldException(order,"signature")}).ready)throw new FieldSupportError("Complete o checklist técnico antes de concluir.");
    const equipmentPending=mobileEquipmentWorkMissing(next,id=>labels.get(id)||"");
    if(equipmentPending.length)throw new FieldSupportError(`Complete o checklist de cada equipamento antes de concluir: ${equipmentPending.map(row=>`${row.title} (${row.missing.join(", ")})`).join("; ").slice(0,600)}.`,409);
    if(command.action==="request-review"){next.fieldCompletionReviewRequired=true;next.fieldCompletionReview=requestCompletionReview(next,session.username,now);}
    else{assertCompletionReview(order,next);next.status="Concluída";next.checkOutAt=now;}
  }
  next.fieldVersion=Number(order.fieldVersion||0)+1;next.updatedAt=now;
  return next;
}
