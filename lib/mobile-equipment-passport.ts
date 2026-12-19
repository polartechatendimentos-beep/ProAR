import {equipmentConditionEvidence} from "./mobile-equipment-condition.ts";
import {findEquipmentByLabelCode,isEquipmentLabelCode,isCompletedMaintenanceStatus,verifyEquipmentLabel} from "./equipment-maintenance-label.ts";
import {eligibleFieldEquipment} from "./mobile-workday.ts";
import {FieldSupportError} from "./field-support.ts";
import {workPhotoKey} from "./order-equipment-checklist.ts";

type Row=Record<string,unknown>;
const text=(value:unknown,limit:number)=>typeof value==="string"?value.trim().slice(0,limit):"";
const safeImage=(value:unknown)=>typeof value==="string"&&(/^\/api\/os-media\/[a-f0-9]{64}\.(jpg|png|webp)$/.test(value)||(value.length<=350000&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value)))?value:"";
const fields=["roomId","sectorId","unitId","structureId"] as const;
const ids=(order:Row)=>[...new Set([...(Array.isArray(order.equipmentIds)?order.equipmentIds:[]),order.equipmentId].filter((v):v is string=>typeof v==="string"&&!!v))];
const unavailable=()=>new FieldSupportError("Equipamento não disponível para este atendimento.",403);
const validId=(value:string)=>/^[A-Za-z0-9_-]{1,120}$/.test(value);

export function technicalEquipmentForOrder(order:Row,equipment:Row[],selector:{id?:string;label?:string},company:string,secret?:string){
 let matches:Row[];
 if(selector.label){
  if(!secret)throw new FieldSupportError("A leitura da etiqueta está indisponível. Selecione o equipamento na lista.",503);
  if(isEquipmentLabelCode(selector.label)){
   const found=findEquipmentByLabelCode(equipment,company,selector.label,secret);
   matches=found?[found]:[];
  }else{
   const identity=verifyEquipmentLabel(selector.label,secret);
   // Do not load the company named by a scanned label; trust only authenticated context.
   matches=identity?.companyId===company?equipment.filter(item=>item.id===identity.equipmentId):[];
  }
 }else{
  const id=selector.id||"";
  matches=validId(id)?equipment.filter(item=>item.id===id):[];
 }
 if(matches.length!==1)throw unavailable();
 const selected=matches[0];
 if(equipment.filter(item=>item.id===selected.id).length!==1||!eligibleFieldEquipment(order,[selected]).length)throw unavailable();
 // A physical label may never resolve by client name alone. Older text-only OS
 // can still select equipment directly, but cannot expose maintenance history.
 if(selector.label&&(!order.customerId||selected.customerId!==order.customerId))throw unavailable();
 return selected;
}
export function fieldEquipmentPassport(selected:Row,current:Row,orders:Row[],now=Date.now()){
 const id=String(selected.id),customer=text(selected.customerId,120),capacity=Number(selected.capacityBtus);
 const explicitlyAssociated=new Set(Array.isArray(selected.historicalServiceOrderIds)?selected.historicalServiceOrderIds.filter(v=>typeof v==="string").slice(0,100):[]);
 const orderIdCounts=new Map<string,number>();
 for(const order of orders)if(typeof order.id==="string")orderIdCounts.set(order.id,(orderIdCounts.get(order.id)||0)+1);
 const eligibleOrders=customer&&customer===current.customerId?orders.filter(order=>{
  const recordId=String(order.id||"");
  if(!validId(recordId)||orderIdCounts.get(recordId)!==1||order.id===current.id||order.customerId!==customer||!isCompletedMaintenanceStatus(order.status))return false;
  const equipmentIds=ids(order);
  if(!equipmentIds.includes(id)&&(!explicitlyAssociated.has(recordId)||equipmentIds.length>0))return false;
  return !fields.some(field=>selected[field]&&order[field]&&selected[field]!==order[field]);
 }):[];
 const history=eligibleOrders.sort((a,b)=>String(b.checkOutAt||b.date||"").localeCompare(String(a.checkOutAt||a.date||""))).slice(0,10).map(order=>{
  const equipmentIds=ids(order),single=equipmentIds.length===1&&equipmentIds[0]===id;
  const photos=order.photos as Record<string,unknown[]>|undefined;
  const photo=(step:"before"|"after")=>safeImage(photos?.[workPhotoKey(id,step)]?.[0])||(single?safeImage(photos?.[step]?.[0]):"");
  const products=single&&Array.isArray(order.catalogItems)?order.catalogItems.flatMap(row=>{
   const name=text(row?.name,150),quantity=Number(row?.quantity);
   return row?.kind==="Produto"&&name&&Number.isFinite(quantity)&&quantity>0?[{name,quantity}]:[];
  }).slice(0,30):[];
  return {id:String(order.id),date:text(order.checkOutAt||order.date,40),service:text(order.service,300),diagnosis:single?text(order.diagnosis,4000):"",report:single?text(order.executedService,8000):"",before:photo("before"),after:photo("after"),products,equipmentSpecific:single};
 });
 return {condition:equipmentConditionEvidence(selected,current,eligibleOrders,now),equipment:{id,name:text(selected.name,150),type:text(selected.equipmentType,80),brand:text(selected.brand,100),model:text(selected.model,100),serialNumber:text(selected.serialNumber,120),capacityBtus:Number.isFinite(capacity)&&capacity>0&&capacity<=1_000_000?capacity:null,refrigerant:text(selected.refrigerant,80),location:text(selected.installationLocation||selected.equipmentUnit,200),installedAt:text(selected.installationDate,30),nextMaintenance:text(selected.nextMaintenanceDate,30)},history};
}
