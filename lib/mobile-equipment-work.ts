import {equipmentWorkRows,equipmentWorkSteps,updateEquipmentWork,usesEquipmentWork,workEquipmentIds,type EquipmentWorkKey,type EquipmentWorkValue} from "./order-equipment-checklist.ts";

/**
 * V80 — checklist individual por equipamento no aplicativo técnico.
 * Reaproveita o mesmo registro `equipmentWork` da OS no desktop, para que técnico,
 * supervisor e comprovante leiam uma única fonte. A etiqueta continua controlada
 * pelo fluxo próprio do aplicativo; aqui só entram as etapas técnicas por aparelho.
 */
type Row=Record<string,unknown>;
type PhotoStep="before"|"after";
export type EquipmentWorkDraftEntry={title?:string;steps?:Partial<Record<EquipmentWorkKey,EquipmentWorkValue>>;photos?:Partial<Record<PhotoStep,string>>};
export type EquipmentWorkDraft=Record<string,EquipmentWorkDraftEntry>;
export type EquipmentWorkStepView={state:"feito"|"na"|"";note:string;hasPhoto:boolean};
export type EquipmentWorkView={id:string;title:string;steps:Partial<Record<EquipmentWorkKey,EquipmentWorkStepView>>};
export type EquipmentWorkStatus={id:string;title:string;steps:(typeof equipmentWorkSteps[number]&{state:"feito"|"na"|"";note:string;hasPhoto:boolean;done:boolean})[];missing:string[];complete:boolean};

/** Each new photo is about 130 KB once encoded; six keep the command under the 1.2 MB route limit together with the other OS photos. */
export const maxEquipmentWorkPhotosPerSend=6;
const photoSteps=new Set<string>(equipmentWorkSteps.filter(step=>step.photo).map(step=>step.key));
const textSteps=new Set<string>(equipmentWorkSteps.filter(step=>!step.photo).map(step=>step.key));
const isRecord=(value:unknown):value is Row=>Boolean(value)&&typeof value==="object"&&!Array.isArray(value);

export function equipmentWorkApplies(service:string,serviceNames:readonly string[],equipmentIds:readonly string[]){
 return usesEquipmentWork({service,equipmentIds:[...equipmentIds],catalogItems:serviceNames.map(name=>({kind:"Serviço",name}))});
}

/** Projection for the technician app: states and notes, never the stored image data. */
export function equipmentWorkView(order:Row):EquipmentWorkView[]|undefined{
 if(!usesEquipmentWork(order))return undefined;
 const stored=isRecord(order.equipmentWork)?order.equipmentWork:{};
 return equipmentWorkRows(order).map(row=>{
  const entry=Object.hasOwn(stored,row.id)&&isRecord(stored[row.id])?stored[row.id] as EquipmentWorkDraftEntry:undefined;
  return {id:row.id,title:row.title,steps:Object.fromEntries(row.steps.map(step=>{
   const raw=entry?.steps?.[step.key];
   return [step.key,{state:raw?.state==="na"?"na":raw?.state==="feito"?"feito":"",note:step.note,hasPhoto:Boolean(step.photo)}];
  }))};
 });
}

/** Mirrors the completion rule of `equipmentWorkRows`, combining what the server holds with the local draft. */
export function equipmentWorkStatus(ids:readonly string[],view:readonly EquipmentWorkView[]|undefined,draft:EquipmentWorkDraft,labelFor:(id:string)=>string=id=>id):EquipmentWorkStatus[]{
 return [...new Set(ids)].map((id,index)=>{
  const server=view?.find(row=>row.id===id),local=Object.hasOwn(draft,id)?draft[id]:undefined;
  const steps=equipmentWorkSteps.map(step=>{
   const saved=server?.steps[step.key],edited=local?.steps?.[step.key];
   const state=edited?.state??saved?.state??"";
   const note=(edited?edited.note??"":saved?.note??"").trim();
   const hasPhoto=Boolean(step.photo&&(local?.photos?.[step.key as PhotoStep]||saved?.hasPhoto));
   const done=step.photo?hasPhoto:Boolean(note)&&(state==="feito"||state==="na");
   return {...step,state,note,hasPhoto,done};
  });
  const missing=steps.filter(step=>!step.done).map(step=>step.label);
  return {id,title:(local?.title??server?.title??"").trim()||labelFor(id)||`Equipamento ${index+1}`,steps,missing,complete:missing.length===0};
 });
}

export function countEquipmentWorkPhotos(draft:EquipmentWorkDraft){
 return Object.values(draft).reduce((total,entry)=>total+Object.values(entry?.photos||{}).filter(Boolean).length,0);
}

/** Server side: validates the technician's per-equipment entries and writes them with the desktop helper. */
export function applyMobileEquipmentWork<T extends Row>(order:T,input:unknown,image:(value:unknown)=>string,fallbackTitle:(id:string)=>string=()=>""):T{
 if(input===undefined)return order;
 if(!isRecord(input))throw new Error("Checklist por equipamento inválido.");
 const allowed=new Set(workEquipmentIds(order));
 const entries=Object.entries(input);
 if(entries.length>20||entries.some(([id])=>!allowed.has(id)))throw new Error("O checklist inclui equipamento que não está vinculado a esta OS.");
 if(entries.length&&!usesEquipmentWork(order))throw new Error("Esta OS não usa checklist individual por equipamento.");
 let photos=0,next=order;
 for(const [id,raw] of entries){
  if(!isRecord(raw))throw new Error("Checklist por equipamento inválido.");
  if(raw.title!==undefined&&(typeof raw.title!=="string"||raw.title.length>150))throw new Error("Identificação do equipamento deve ter até 150 caracteres.");
  const stored=isRecord(next.equipmentWork)&&isRecord((next.equipmentWork as Row)[id])?((next.equipmentWork as Row)[id] as EquipmentWorkDraftEntry):undefined;
  const title=(typeof raw.title==="string"?raw.title:stored?.title??fallbackTitle(id)).trim();
  if(raw.steps!==undefined){
   if(!isRecord(raw.steps))throw new Error("Etapas do equipamento inválidas.");
   for(const [key,value] of Object.entries(raw.steps)){
    if(!textSteps.has(key)||!isRecord(value)||!["feito","na"].includes(String(value.state))||(value.note!==undefined&&(typeof value.note!=="string"||value.note.length>300)))throw new Error("Etapa do equipamento inválida.");
    next=updateEquipmentWork(next,id,title,key as EquipmentWorkKey,{state:value.state as "feito"|"na",note:String(value.note||"").trim()});
   }
  }
  if(raw.photos!==undefined){
   if(!isRecord(raw.photos))throw new Error("Fotos do equipamento inválidas.");
   for(const [key,value] of Object.entries(raw.photos)){
    if(!photoSteps.has(key))throw new Error("Foto do equipamento inválida.");
    if(value==null||value==="")continue;
    if(++photos>maxEquipmentWorkPhotosPerSend)throw new Error(`Envie até ${maxEquipmentWorkPhotosPerSend} fotos de equipamentos por vez. Salve a execução e continue.`);
    next=updateEquipmentWork(next,id,title,key as EquipmentWorkKey,image(value));
   }
  }
  if(raw.title!==undefined&&raw.steps===undefined&&raw.photos===undefined){
   const all=isRecord(next.equipmentWork)?next.equipmentWork as Row:{};
   next={...next,equipmentWork:{...all,[id]:{...(stored||{}),title:title.slice(0,150)}}};
  }
 }
 return next;
}

/** Equipment still missing technical steps; empty when the OS does not use the per-equipment checklist. */
export function mobileEquipmentWorkMissing(order:Row,labelFor:(id:string)=>string=()=>""){
 if(!usesEquipmentWork(order))return [];
 const stored=isRecord(order.equipmentWork)?order.equipmentWork:{};
 return equipmentWorkRows(order).map(row=>({id:row.id,title:(Object.hasOwn(stored,row.id)&&isRecord(stored[row.id])&&typeof (stored[row.id] as Row).title==="string"&&String((stored[row.id] as Row).title).trim()?row.title:labelFor(row.id)||row.title),missing:row.steps.filter(step=>!step.done).map(step=>step.label)})).filter(row=>row.missing.length);
}
