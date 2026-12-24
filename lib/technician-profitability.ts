import {orderCostEvidence} from "./order-cost-evidence.ts";
type Row=Record<string,unknown>;
type Group={id:string;label:string;count:number;complete:number;revenue:number;cost:number;result:number;travelCount:number;travel:number;timeCount:number;plannedMinutes:number;elapsedMinutes:number;negativeOrders:number};
const id=(v:unknown)=>typeof v==="string"&&v.trim()===v&&v.length>0?v:"";
const round=(v:number)=>Math.round(v*100)/100;
function dateValid(v:unknown):v is string{
 if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
 const t=Date.parse(v+"T12:00:00Z");return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===v;
}
function timestamp(v:unknown){
 if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(v)||!dateValid(v.slice(0,10)))return null;
 const t=Date.parse(v);return Number.isFinite(t)?t:null;
}
function counts(rows:Row[]){const m=new Map<string,number>();for(const row of rows){const key=id(row.id);if(key)m.set(key,(m.get(key)??0)+1);}return m;}
export function technicianProfitability(orders:Row[],employees:Row[],catalog:Row[],ledger:Row[],entries:Row[]=[],from="",to=""){
 const invalidRange=Boolean((from&&!dateValid(from))||(to&&!dateValid(to))||(from&&to&&from>to));
 const groups=new Map<string,Group>(),orderCounts=counts(orders),employeeCounts=counts(employees);
 const employeesById=new Map(employees.filter(e=>employeeCounts.get(id(e.id))===1).map(e=>[id(e.id),e]));
 let unlinked=0,ambiguous=0,invalidOrders=0,undated=0,eligible=0;
 if(!invalidRange)for(const order of orders){
  if(!/^conclu[ií]d[ao]$/i.test(String(order.status||"").trim()))continue;
  const date=typeof order.date==="string"&& (dateValid(order.date)||timestamp(order.date)!==null)?order.date.slice(0,10):"";
  if(!dateValid(date)){undated++;if(from||to)continue;}
  else if((from&&date<from)||(to&&date>to))continue;
  eligible++;
  const orderId=id(order.id);
  if(!orderId||orderCounts.get(orderId)!==1){invalidOrders++;continue;}
  const a=id(order.employeeId),b=id(order.techId);
  if((order.employeeId!=null&&order.employeeId!==""&&!a)||(order.techId!=null&&order.techId!==""&&!b)||(a&&b&&a!==b)){ambiguous++;continue;}
  const employeeId=a||b;
  if(!employeeId){unlinked++;continue;}
  const employee=employeesById.get(employeeId);
  if(!employee){ambiguous++;continue;}
  const group=groups.get(employeeId)??{id:employeeId,label:typeof employee.name==="string"&&employee.name.trim()?employee.name:employeeId,count:0,complete:0,revenue:0,cost:0,result:0,travelCount:0,travel:0,timeCount:0,plannedMinutes:0,elapsedMinutes:0,negativeOrders:0};
  group.count++;
  const e=orderCostEvidence(order,catalog,ledger,entries);
  if(e.result!==null&&e.revenue!==null){group.complete++;group.revenue+=e.revenue;group.cost+=e.identified;group.result+=e.result;if(e.result<0)group.negativeOrders++;}
  if(e.travel!==null){group.travelCount++;group.travel+=e.travel;}
  const start=timestamp(order.checkInAt),end=timestamp(order.checkOutAt),planned=order.estimatedDurationMinutes;
  if(start!==null&&end!==null&&end>=start&&typeof planned==="number"&&Number.isFinite(planned)&&planned>0){
   group.timeCount++;group.plannedMinutes+=planned;group.elapsedMinutes+=(end-start)/60000;
  }
  groups.set(employeeId,group);
 }
 return {invalidRange,eligible,unlinked,ambiguous,invalidOrders,undated,groups:[...groups.values()].map(g=>({...g,revenue:round(g.revenue),cost:round(g.cost),result:round(g.result),travel:round(g.travel),plannedMinutes:round(g.plannedMinutes),elapsedMinutes:round(g.elapsedMinutes),varianceMinutes:round(g.elapsedMinutes-g.plannedMinutes),margin:g.complete&&g.revenue>0?round(g.result/g.revenue*100):null})).sort((a,b)=>a.result-b.result||a.label.localeCompare(b.label,"pt-BR"))};
}
