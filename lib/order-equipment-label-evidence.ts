type Photos=Record<string,string[]>;
export type MissingEquipmentLabels=Record<string,string>;
export const equipmentLabelCategory=(id:string)=>"Etiqueta do equipamento "+id;
export function selectedLabelIds(ids:readonly string[]){
 return [...new Set(ids.filter(id=>typeof id==="string"&&id.trim()&&id.length<=180))];
}
export function equipmentLabelProgress(ids:readonly string[],photos:Photos,missing:MissingEquipmentLabels={},legacyAbsent=false){
 const selected=selectedLabelIds(ids);
 const entries=selected.map(id=>({id,photo:photos[equipmentLabelCategory(id)]?.[0]||"",reason:Object.hasOwn(missing,id)?String(missing[id]||"").trim():""}));
 const legacy=Boolean(photos.Etiqueta?.length||legacyAbsent);
 const count=entries.filter(row=>row.photo||row.reason).length;
 return {entries,count,total:selected.length,legacy,ready:selected.length>1?count===selected.length:count===1||legacy};
}
export function applyEquipmentLabelPhoto<T extends {equipmentIds?:string[];equipmentId?:string;photos?:Photos;equipmentLabelMissing?:MissingEquipmentLabels}>(order:T,id:string,image:string):T{
 if(!selectedLabelIds(order.equipmentIds??(order.equipmentId?[order.equipmentId]:[])).includes(id))return order;
 const missing={...order.equipmentLabelMissing};delete missing[id];
 return {...order,photos:{...order.photos,[equipmentLabelCategory(id)]:[image]},equipmentLabelMissing:missing};
}
