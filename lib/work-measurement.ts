import {normalizeWorkStatus} from "./work-status.ts";
type Row=Record<string,unknown>;
export type MeasurementUnit={id:string;block:string;lot:number;eventId:string;completedAt:string;responsible:string};
export type WorkMeasurement={id:string;units:MeasurementUnit[];note:string;createdBy:string;createdAt:string;status:"Pendente"|"Conferida internamente"|"Rejeitada";review?:{by:string;at:string;reason:string}};
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
const obj=(v:unknown):Row=>v&&typeof v==="object"&&!Array.isArray(v)?v as Row:{};
const rows=(v:unknown):Row[]=>Array.isArray(v)?v.map(obj):[];
const text=(v:unknown,max:number)=>typeof v==="string"&&!!str(v)&&str(v).length<=max&&!/[\x00-\x1f\x7f]/.test(v);
const fail=(error:string,status=422)=>({ok:false as const,error,status});
export function measurementUnits(project:Row,map:Row):MeasurementUnit[]{
 const houses=rows(map.houses),blocks=rows(project.blocks);
 return houses.flatMap(h=>{
  const id=str(h.id),block=str(h.block),lot=h.lot;
  const matches=blocks.filter(b=>b.block===block);
  if(!id||!block||block==="Áreas Comuns"||h.kind==="common"||!Number.isSafeInteger(lot)||Number(lot)<1||matches.length!==1||!Number.isSafeInteger(matches[0].houses)||Number(lot)>Number(matches[0].houses)||id!==block+"-"+String(lot).padStart(2,"0")||houses.filter(x=>x.id===id).length!==1||normalizeWorkStatus(h.status)!=="SERVIÇO CONCLUÍDO")return [];
  const history=rows(h.history);
  const last=history[0],eventId=str(last?.id),completedAt=str(last?.completedAt);
  if(!last||!eventId||history.filter(x=>x.id===eventId).length!==1||normalizeWorkStatus(last.status)!=="SERVIÇO CONCLUÍDO"||!completedAt||!Number.isFinite(Date.parse(completedAt))||!Number.isFinite(Date.parse(str(last.createdAt)))||Date.parse(completedAt)!==Date.parse(str(last.createdAt)))return [];
  return [{id,block,lot:Number(lot),eventId,completedAt,responsible:str(last.responsible)}];
 });
}
export function measurementUnitMatches(a:MeasurementUnit,b:MeasurementUnit){return a.id===b.id&&a.block===b.block&&a.lot===b.lot&&a.eventId===b.eventId&&a.completedAt===b.completedAt&&a.responsible===b.responsible;}
export function measurementAvailable(records:WorkMeasurement[],units:MeasurementUnit[]){
 const committed=new Set(records.filter(r=>r.status!=="Rejeitada").flatMap(r=>r.units.map(u=>u.id)));
 return units.filter(u=>!committed.has(u.id));
}
export function mutateWorkMeasurement(records:WorkMeasurement[],units:MeasurementUnit[],body:Row,author:string,now:string,canReview:boolean){
 if(!Array.isArray(records)||records.some(r=>!r||!str(r.id)||!Array.isArray(r.units)||!r.units.length||r.units.some(u=>!u||!str(u.id)||!str(u.eventId))||!["Pendente","Conferida internamente","Rejeitada"].includes(r.status))||new Set(records.map(r=>r.id)).size!==records.length)return fail("Histórico de medição inconsistente.",409);
 const id=str(body.measurementId),action=str(body.action);
 if(!text(body.measurementId,100))return fail("Identificação inválida.");
 const existing=records.find(r=>r.id===id);
 if(action==="measurement_create"){
  if(existing)return fail("Medição já registrada.",409);
  if(records.length>=300)return fail("Limite de histórico atingido.",409);
  if(!Array.isArray(body.unitIds)||!body.unitIds.length||body.unitIds.length>50||body.unitIds.some(x=>!text(x,100))||new Set(body.unitIds).size!==body.unitIds.length||!text(body.note,300))return fail("Selecione até 50 unidades e informe a referência da medição.");
  const available=measurementAvailable(records,units);
  const selected=body.unitIds.map(id=>available.find(row=>row.id===id));
  if(selected.some(u=>!u))return fail("Unidade sem conclusão comprovada ou já incluída em medição.",409);
  const entry:WorkMeasurement={id,units:selected as MeasurementUnit[],note:str(body.note),createdAt:now,createdBy:author,status:"Pendente"};
  return {ok:true as const,records:[entry,...records]};
 }
 if(action!=="measurement_review"&&action!=="measurement_reject")return fail("Ação inválida.",400);
 if(!canReview)return fail("Sem permissão para revisar a medição.",403);
 if(!existing)return fail("Medição não localizada.",404);
 if(existing.status!=="Pendente")return fail("Medição já revisada.",409);
 if(!text(body.reason,300))return fail("Informe o motivo da decisão.");
 if(action==="measurement_review"&&existing.units.some(u=>!units.some(live=>measurementUnitMatches(u,live))))return fail("Conclusão da unidade mudou. Rejeite e confira novamente.",409);
 const status:WorkMeasurement["status"]=action==="measurement_review"?"Conferida internamente":"Rejeitada";
 return {ok:true as const,records:records.map(r=>r.id===id?{...r,status,review:{by:author,at:now,reason:str(body.reason)}}:r)};
}
