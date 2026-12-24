import {auditCatalogMargin,type CatalogMarginInput} from "./catalog-margin-audit.ts";
import {PRODUCT_PRICE_TABLES,validProductTablePrices,type ProductTablePrices} from "./pdv-price-tables.ts";
import {orderCostEvidence} from "./order-cost-evidence.ts";
type Row=Record<string,unknown>;
const round=(n:number)=>{if(!Number.isFinite(n)||Math.abs(n)>1e12)throw Error("Valor fora do limite.");return Math.round(n*100)/100;};
const up=(n:number)=>{round(n);return Math.ceil(n*100-1e-8)/100;};
const nonnegative=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n)&&n>=0;
export type TenderLine={id:string;label:string;quantity:number;material:number|null;labor:number|null;other:number|null;referenceUnit:number|null};
export type TenderExpenses={visits:number;kmRoundTrip:number;costPerKm:number;tollsPerVisit:number;people:number;nights:number;hotelPerPerson:number;days:number;mealsPerPersonDay:number;otherFixed:number};
export type TenderScenario={tax:number;fees:number;risk:number;margin:number;bid:number|null};
export function tenderLot(lines:TenderLine[],expenses:TenderExpenses,scenario:TenderScenario){
 if(!lines.length||lines.length>200||new Set(lines.map(l=>l.id)).size!==lines.length)throw Error("Informe itens distintos.");
 if(Object.values(expenses).some(v=>!nonnegative(v)))throw Error("Revise os custos de deslocamento e estadia.");
 for(const key of ["visits","people","nights","days"] as const)if(!Number.isInteger(expenses[key]))throw Error("Informe quantidades inteiras.");
 for(const key of ["tax","fees","risk","margin"] as const)if(!nonnegative(scenario[key])||scenario[key]>=100)throw Error("Revise os percentuais.");
 if(scenario.bid!==null&&!nonnegative(scenario.bid))throw Error("Lance inválido.");
 const rows=lines.map(line=>{
  if(!line.label.trim()||!nonnegative(line.quantity)||line.quantity<=0||[line.material,line.labor,line.other,line.referenceUnit].some(v=>v!==null&&!nonnegative(v)))throw Error("Revise nome, quantidade e valores de cada item.");
  const complete=[line.material,line.labor,line.other].every(v=>v!==null);
  return {...line,cost:complete?round(line.quantity*((line.material??0)+(line.labor??0)+(line.other??0))):null,reference:line.referenceUnit!==null?round(line.quantity*line.referenceUnit):null};
 });
 const travel=round(expenses.visits*(expenses.kmRoundTrip*expenses.costPerKm+expenses.tollsPerVisit));
 const hospitality=round(expenses.people*(expenses.nights*expenses.hotelPerPerson+expenses.days*expenses.mealsPerPersonDay));
 const fixed=round(travel+hospitality+expenses.otherFixed);
 const complete=rows.every(row=>row.cost!==null);
 const reference=rows.every(row=>row.reference!==null)?round(rows.reduce((s,r)=>s+(r.reference??0),0)):null;
 const costs=complete?round(rows.reduce((s,r)=>s+(r.cost??0),fixed)):null;
 const reserve=costs===null?null:round(costs*scenario.risk/100);
 const total=costs===null||reserve===null?null:round(costs+reserve);
 const divisor=1-(scenario.tax+scenario.fees)/100, targetDivisor=divisor-scenario.margin/100;
 const minimum=total!==null&&total>0&&divisor>0?up(total/divisor):null;
 const target=total!==null&&total>0&&targetDivisor>0?up(total/targetDivisor):null;
 const maximumDiscount=minimum!==null&&reference!==null&&reference>0&&reference>=minimum?Math.floor((1-minimum/reference)*1000000)/10000:null;
 const profit=scenario.bid!==null&&total!==null&&total>0&&divisor>0?round(scenario.bid*divisor-total):null;
 return {rows,complete,reference,travel,hospitality,fixed,costs,reserve,total,minimum,target,maximumDiscount,profit,belowMinimum:scenario.bid!==null&&minimum!==null&&scenario.bid<minimum,referenceInsufficient:reference!==null&&minimum!==null&&reference<minimum};
}
export type PricingRecord=CatalogMarginInput&{id:string;name:string;status?:string;tablePrices?:ProductTablePrices;technicalSheet?:{productId:string;quantityPerUnit:number}[]};
export function commercialPriceReview(item:PricingRecord,products:PricingRecord[]){
 const prices=[{name:"Padrão",price:item.value},...(validProductTablePrices(item.tablePrices)?PRODUCT_PRICE_TABLES.filter(key=>item.tablePrices?.[key]!==undefined).map(key=>({name:key,price:item.tablePrices?.[key]})):[])];
 const tables=prices.map(({name,price})=>({name,...auditCatalogMargin({...item,value:price})}));
 const sheet=item.technicalSheet??[];
 const materialLines=(item.costLines??[]).filter(line=>line.id.startsWith("sheet:"));
 const drift=sheet.flatMap(row=>{
  const matches=products.filter(p=>p.id===row.productId&&!/^inativ/i.test(p.status||""));
  const saved=materialLines.filter(line=>line.id==="sheet:"+row.productId);
  const current=matches.length===1&&nonnegative(matches[0].cost)&&matches[0].cost>0?matches[0].cost:null;
  return [{id:row.productId,name:matches.length===1?matches[0].name:row.productId,current,previous:saved.length===1?saved[0].unitCost:null}];
 }).filter((r,i,a)=>a.findIndex(v=>v.id===r.id)===i);
 const increases=drift.filter(r=>r.current!==null&&r.previous!==null&&r.current>r.previous+0.005);
 const missing=drift.filter(r=>r.current===null||r.previous===null);
 const minimum=tables[0].minimum,base=item.value;
 const maxDiscount=minimum!==null&&nonnegative(base)&&base>0&&base>=minimum?Math.floor((1-minimum/base)*10000)/100:null;
 return {tables,increases,missing,maxDiscount};
}
export function profitabilityByLink(orders:Row[],catalog:Row[],ledger:Row[],mode:"customerId"|"certameId",entries:Row[]=[]){
 const groups=new Map<string,{id:string;label:string;count:number;complete:number;revenue:number;cost:number;result:number;reference:number;comparable:number;comparableCost:number}>();
 let unlinked=0;
 for(const order of orders){
  if(!/conclu[ií]d/i.test(String(order.status||"")))continue;
  const id=typeof order[mode]==="string"?String(order[mode]).trim():"";
  if(!id){unlinked++;continue;}
  const group=groups.get(id)??{id,label:mode==="customerId"?String(order.client||id):id,count:0,complete:0,revenue:0,cost:0,result:0,reference:0,comparable:0,comparableCost:0};
  const evidence=orderCostEvidence(order,catalog,ledger,entries);group.count++;
  if(evidence.result!==null&&evidence.revenue!==null){group.complete++;group.revenue+=evidence.revenue;group.cost+=evidence.identified;group.result+=evidence.result;
   if(evidence.plannedReference!==null){group.comparable++;group.reference+=evidence.plannedReference;group.comparableCost+=evidence.identified;}
  }
  groups.set(id,group);
 }
 return {unlinked,groups:[...groups.values()].map(g=>({...g,revenue:round(g.revenue),cost:round(g.cost),result:round(g.result),reference:round(g.reference),comparableCost:round(g.comparableCost),allComplete:g.complete===g.count})).sort((a,b)=>b.count-a.count)};
}
