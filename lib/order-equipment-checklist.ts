import {equipmentLabelProgress,selectedLabelIds} from "./order-equipment-label-evidence.ts";

export const equipmentWorkSteps = [
 {key:"before",label:"Foto antes do serviço",photo:true},
 {key:"vacuum",label:"Registro do vácuo",photo:false,placeholder:"Ex.: leitura final, unidade e tempo de estabilização"},
 {key:"tightness",label:"Estanqueidade",photo:false,placeholder:"Registre o resultado da verificação"},
 {key:"electrical",label:"Conferência elétrica",photo:false,placeholder:"Ex.: tensão medida e conferência registrada"},
 {key:"drain",label:"Teste do dreno",photo:false,placeholder:"Registre o resultado da verificação"},
 {key:"test",label:"Teste funcional final",photo:false,placeholder:"Ex.: resultado do teste e observações"},
 {key:"after",label:"Foto após o serviço",photo:true},
] as const;
export type EquipmentWorkKey=typeof equipmentWorkSteps[number]["key"];
export type EquipmentWorkValue={state?:"feito"|"na",note?:string};
export type EquipmentWorkEntry={title?:string,steps?:Partial<Record<EquipmentWorkKey,EquipmentWorkValue>>};
type Order=Record<string,unknown>;
type PhotoMap=Record<string,string[]>;
export const workPhotoKey=(id:string,key:EquipmentWorkKey)=>`Evidência ${key} do equipamento ${id}`;
export const workEquipmentIds=(order:Order)=>selectedLabelIds(Array.isArray(order.equipmentIds)?order.equipmentIds:typeof order.equipmentId==="string"?[order.equipmentId]:[]);
export function usesEquipmentWork(order:Order){
 const descriptions=[order.service,order.serviceType,...(Array.isArray(order.catalogItems)?order.catalogItems.filter(row=>row?.kind==="Serviço").map(row=>row.name):[])];
 return workEquipmentIds(order).length>0 && descriptions.some(value=>typeof value==="string" && /\b(?:re)?instala[çc]/i.test(value.normalize("NFC")));
}
const plain=(input:unknown,max:number)=>typeof input==="string"?input.trim().slice(0,max):"";
export function equipmentWorkRows(order:Order){
 const values=(order.equipmentWork||{}) as Record<string,EquipmentWorkEntry>;
 const photos=(order.photos||{}) as PhotoMap;
 const ids=workEquipmentIds(order);
 const labels=equipmentLabelProgress(ids,photos,order.equipmentLabelMissing as Record<string,string>|undefined,order.equipmentLabelAbsent===true);
 return ids.map((id,index)=>{
   const entry=Object.hasOwn(values,id)?values[id]:undefined;
   const label=labels.entries[index];
   const steps=equipmentWorkSteps.map(step=>{
     const value=entry?.steps?.[step.key];
     const note=plain(value?.note,300);
     const photo=photos[workPhotoKey(id,step.key)]?.[0]||"";
     const waived=!step.photo&&value?.state==="na"&&Boolean(note);
     return {...step,needsPhoto:step.photo,note,photo,state:value?.state==="na"?"na":"feito",waived,done:step.photo?Boolean(photo):waived||(value?.state==="feito"&&Boolean(note))};
   });
   const missing=[...(!label.photo&&!label.reason?["Etiqueta"]:[]),...steps.filter(step=>!step.done).map(step=>step.label)];
   return {id,title:plain(entry?.title,150)||`Equipamento ${index+1}`,label,steps,missing,complete:missing.length===0};
 });
}
export function updateEquipmentWork<T extends Order>(order:T,id:string,title:string,key:EquipmentWorkKey,value:EquipmentWorkValue|string):T{
 if(!workEquipmentIds(order).includes(id)||!equipmentWorkSteps.some(step=>step.key===key && (!step.photo||typeof value==="string")))return order;
 const all=(order.equipmentWork||{}) as Record<string,EquipmentWorkEntry>;
 const prior=Object.hasOwn(all,id)?all[id]:undefined;
 return {...order,equipmentWork:{...all,[id]:{...prior,title:title.slice(0,150),steps:{...prior?.steps,...(typeof value==="string"?{}:{[key]:{state:value.state==="na"?"na":"feito",note:value.note?.slice(0,300)||""}})}}},
  ...(typeof value==="string"?{photos:{...(order.photos as PhotoMap),[workPhotoKey(id,key)]:value?[value]:[]}}:{})};
}
/** Old completed orders can still be corrected without retroactively requiring field evidence. */
export function equipmentCompletionRequired(base:Order,next:Order){
 const completed=(status:unknown)=>/conclu[ií]d|faturad|finalizad/i.test(String(status||""));
 return !completed(base.status)&&completed(next.status)&&usesEquipmentWork(next);
}
