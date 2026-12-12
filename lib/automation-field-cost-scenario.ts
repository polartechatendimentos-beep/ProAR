import {financeCents} from "./automation-finance-overview.ts";
export type LaborOrder={id?:unknown;status?:unknown;employeeId?:unknown;techId?:unknown;checkInAt?:unknown;checkOutAt?:unknown};
export type LaborEmployee={id?:unknown;name?:unknown};
const validId=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=200&&v.trim()===v;
function instant(v:unknown){
 if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(v))return null;
 const n=Date.parse(v);
 if(!Number.isFinite(n))return null;
 const canonical=new Date(n).toISOString(),normalized=v.replace(/(?:\.(\d{1,3}))?Z$/,(_,ms:string|undefined)=>"."+String(ms??"").padEnd(3,"0")+"Z");
 return canonical===normalized?n:null;
}
export function laborEvidence(orders:readonly LaborOrder[],employees:readonly LaborEmployee[],orderId:string,now:string){
 if(!validId(orderId)||orders.length>10000||employees.length>10000||instant(now)===null)throw Error("Fonte ou seleção inválida.");
 const rows=orders.filter(o=>o?.id===orderId);
 if(rows.length!==1)throw Error("OS inexistente ou duplicada.");
 const o=rows[0],start=instant(o.checkInAt),end=instant(o.checkOutAt),current=instant(now)!;
 const employeeId=validId(o.employeeId)?o.employeeId:validId(o.techId)?o.techId:null;
 const contradictory=validId(o.employeeId)&&validId(o.techId)&&o.employeeId!==o.techId;
 const staff=employeeId&&!contradictory?employees.filter(e=>e?.id===employeeId):[];
 const employee=staff.length===1?staff[0]:null;
 const elapsed=start!==null&&end!==null&&end>start&&end<=current&&end-start<=24*3600000?end-start:null;
 const cancelled=typeof o.status==="string"&&/cancelad/i.test(o.status);
 return {orderId,orderStatus:typeof o.status==="string"?o.status:null,employeeId:employee?employeeId:null,employeeName:typeof employee?.name==="string"?employee.name.slice(0,200):null,elapsedMs:elapsed,checkInAt:start===null?null:new Date(start).toISOString(),checkOutAt:end===null?null:new Date(end).toISOString(),complete:elapsed!==null&&!!employee&&!cancelled,cancelled,persisted:false as const};
}
type Travel={mode:"per_km";km:number;rate:number}|{mode:"fuel_only";km:number;kmPerLiter:number;pricePerLiter:number}|{mode:"none"};
export type FieldScenario={elapsedMs:number;people:number;hourlyRate:number;travel:Travel;extraExpense:number};
function positiveScaled(v:unknown,scale:number,max:number,allowZero=false){
 if(typeof v!=="number"||!Number.isFinite(v)||v<0||(!allowZero&&v===0)||v>max)throw Error("Parâmetro fora dos limites.");
 const n=Math.round(v*scale);
 if(!Number.isSafeInteger(n)||Math.abs(v*scale-n)>0.0001)throw Error("Precisão inválida.");
 return n;
}
export function fieldCostScenario(input:FieldScenario){
 if(!Number.isSafeInteger(input.elapsedMs)||input.elapsedMs<=0||input.elapsedMs>24*3600000||!Number.isInteger(input.people)||input.people<1||input.people>20)throw Error("Informe duração e equipe válidas.");
 const hourly=financeCents(input.hourlyRate),extra=financeCents(input.extraExpense);
 if(hourly===null||hourly===0||hourly>10000000||extra===null)throw Error("Informe custos válidos.");
 const laborCents=Math.round(input.elapsedMs/3600000*input.people*hourly);
 let travelCents=0;
 if(input.travel.mode==="per_km"){
  const km=positiveScaled(input.travel.km,1000,10000,true),rate=financeCents(input.travel.rate);
  if(rate===null||rate<=0||rate>100000)throw Error("Tarifa por km inválida.");
  travelCents=Math.round(km*rate/1000);
 }else if(input.travel.mode==="fuel_only"){
  const km=positiveScaled(input.travel.km,1000,10000,true),efficiency=positiveScaled(input.travel.kmPerLiter,1000,100);
  const price=financeCents(input.travel.pricePerLiter);
  if(efficiency<100||price===null||price<=0||price>100000)throw Error("Consumo ou preço inválido.");
  travelCents=Math.round(km/efficiency*price);
 }else if(input.travel.mode!=="none")throw Error("Método de deslocamento inválido.");
 const totalCents=laborCents+travelCents+extra;
 if(!Number.isSafeInteger(totalCents))throw Error("Total fora do limite.");
 return {laborCents,travelCents,extraCents:extra,totalCents,travelMode:input.travel.mode,simulation:true as const,persisted:false as const};
}
