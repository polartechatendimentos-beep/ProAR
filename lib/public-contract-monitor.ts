import {validAgendaDate} from "./agenda-calendar.ts";
import {calculateCertameItemBalance,type CertameItem,type CertameMovement} from "./public-contracts.ts";
type Row=Record<string,unknown>;
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
const normalized=(v:unknown)=>str(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const list=(v:unknown):Row[]=>Array.isArray(v)?v.filter((r):r is Row=>Boolean(r&&typeof r==="object"&&!Array.isArray(r))):[];
const validMoney=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1e9;
const positive=(v:unknown):v is number=>validMoney(v)&&v>0;
const numeric=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=1e9;
const cents=(n:number)=>Math.round(n*100);
const daysTo=(a:string,b:string)=>Math.round((Date.parse(b+"T12:00:00Z")-Date.parse(a+"T12:00:00Z"))/864e5);
const ids=(rows:Row[])=>{const m=new Map<string,number>();for(const r of rows)if(str(r.id))m.set(str(r.id),(m.get(str(r.id))||0)+1);return m;};
export function contractReviewError(r:Row):string|null{
 const date=r.contractAdjustmentReviewDate,reference=r.contractAdjustmentReference;
 if(date===undefined||date===null||date==="")return reference===undefined||reference===null||reference===""?null:"Informe a data de revisão do reajuste ou remova a referência.";
 if(typeof date!=="string"||!validAgendaDate(date)||typeof reference!=="string"||reference.trim().length<3||reference.length>180)return "Informe data válida e referência contratual para a revisão do reajuste.";
 if(typeof r.date==="string"&&validAgendaDate(r.date)&&date<r.date||typeof r.endDate==="string"&&validAgendaDate(r.endDate)&&date>r.endDate)return "A data de revisão precisa estar dentro da vigência cadastrada.";
 return null;
}
const terminal=(r:Row)=>/^(encerrad[ao]|cancelad[ao]|suspens[ao])$/.test(normalized(r.status));
const key=(order:string,item:string)=>JSON.stringify([order,item]);
export function contractPortfolioMonitor(contracts:Row[],commitments:Row[],orders:Row[],today:string){
 if(!validAgendaDate(today))throw Error("Data de referência inválida.");
 const contractIds=ids(contracts),orderIds=ids(orders),commitmentIds=ids(commitments);
 const ordersBy=new Map(orders.filter(o=>orderIds.get(str(o.id))===1).map(o=>[str(o.id),o]));
 const allAllocationIds=ids(commitments.filter(c=>!/^cancelad[ao]$/.test(normalized(c.status))).flatMap(c=>list(c.empenhoAllocations)));
 let unlinkedCommitments=0,invalidContracts=0;
 for(const c of commitments){if(!/^cancelad[ao]$/.test(normalized(c.status))&&contractIds.get(str(c.certameId))!==1)unlinkedCommitments++;}
 const rows=contracts.flatMap(contract=>{
  const id=str(contract.id);if(!id||contractIds.get(id)!==1){invalidContracts++;return [];}
  const start=str(contract.date),end=str(contract.endDate),datesValid=validAgendaDate(start)&&validAgendaDate(end)&&start<=end;
  const until=datesValid?daysTo(today,end):null;
  const reviewDate=str(contract.contractAdjustmentReviewDate),reviewRef=str(contract.contractAdjustmentReference),reviewError=contractReviewError(contract);
  const reviewDays=!reviewError&&reviewDate?daysTo(today,reviewDate):null;
  const inactive=terminal(contract);
  const status=inactive?str(contract.status):!datesValid?"Vigência a conferir":start>today?"Início futuro":(until??0)<0?"Prazo final passado":(until??0)<=30?"Vence em até 30 dias":"Dentro da vigência cadastrada";
  const items=list(contract.certameItems),itemIds=ids(items),movementIds=ids(items.flatMap(i=>list(i.movements))),correlations=new Set<string>();
  let complete=items.length>0&&Array.isArray(contract.certameItems)&&items.length===contract.certameItems.length,executionComplete=true,contracted=0,reserved=0,executed=0,available=0,verified=0;
  const evidence=new Map<string,number>();
  for(const item of items){
   const itemId=str(item.id),moves=list(item.movements),valid=Boolean(itemId&&itemIds.get(itemId)===1&&str(item.certameId)===id&&positive(item.contractedQuantity)&&validMoney(item.unitValue)&&(!item.movements||Array.isArray(item.movements)&&moves.length===item.movements.length));
   let ok=valid;
   for(const m of moves){
    const correlation=str(m.correlationId);
    if(correlation&&correlations.has(correlation))ok=false;if(correlation)correlations.add(correlation);
    if(!str(m.id)||movementIds.get(str(m.id))!==1||str(m.certameId)!==id||str(m.itemId)!==itemId||![m.reservedDelta,m.executedDelta,m.cancelledDelta].every(numeric))ok=false;
    const r=Number(m.reservedDelta),e=Number(m.executedDelta),c=Number(m.cancelledDelta),kind=normalized(m.type);
    if(!((kind==="reserva"&&r>0&&e===0&&c===0)||(kind==="execucao"&&e>0&&r===-e&&c===0)||(kind==="liberacao"&&r<0&&e===0&&c===0)||(kind==="estorno"&&e<0&&r===0&&c===0)||(kind==="ajuste autorizado"&&c>0&&r===0&&e===0)))ok=false;
   }
   if(!ok){complete=false;executionComplete=false;continue;}
   const b=calculateCertameItemBalance(item as unknown as CertameItem,moves as unknown as CertameMovement[]);
   if(![b.reservedQuantity,b.executedQuantity,b.cancelledQuantity,b.availableQuantity,b.contractedValue,b.executedValue,b.availableValue].every(Number.isFinite)||b.reservedQuantity<0||b.executedQuantity<0||b.cancelledQuantity<0){complete=false;executionComplete=false;continue;}
   contracted+=cents(b.contractedValue);reserved+=cents(b.reservedQuantity*Number(item.unitValue));executed+=cents(b.executedValue);available+=cents(b.availableValue);verified++;
   const executedByOrder=new Map<string,number>();
   for(const m of moves){if(Number(m.executedDelta)===0)continue;const orderId=str(m.serviceOrderId);if(!orderId){executionComplete=false;continue;}executedByOrder.set(orderId,(executedByOrder.get(orderId)||0)+Number(m.executedDelta));}
   for(const [orderId,quantity] of executedByOrder){
    if(quantity===0)continue;const order=ordersBy.get(orderId);
    const links=list(order?.contractItems).filter(l=>str(l.certameItemId)===itemId);
    const referenced=links.map(l=>str(l.executionMovementId));
    // Only completed, explicitly linked OS and same item's actual execution history. Price changes require review.
    if(quantity<0||!order||str(order.certameId)!==id||!/^concluid[ao]$/.test(normalized(order.status))||!links.length||
     new Set(referenced).size!==referenced.length||links.some(l=>!positive(l.quantity)||!validMoney(l.unitValue)||l.unitValue!==item.unitValue||!moves.some(m=>str(m.id)===str(l.executionMovementId)&&str(m.serviceOrderId)===orderId&&normalized(m.type)==="execucao"&&Number(m.executedDelta)>0&&Math.abs(Number(m.executedDelta)-Number(l.quantity))<=0.001))||
     Math.abs(links.reduce((n,l)=>n+Number(l.quantity),0)-quantity)>0.001){executionComplete=false;continue;}
    evidence.set(key(orderId,itemId),cents(quantity*Number(item.unitValue)));
   }
  }
  for(const order of orders){if(str(order.certameId)!==id||!/^concluid[ao]$/.test(normalized(order.status)))continue;const links=list(order.contractItems);if(!links.length||links.some(link=>!evidence.has(key(str(order.id),str(link.certameItemId)))))executionComplete=false;}
  if(validMoney(contract.value)&&complete&&Math.abs(cents(contract.value)-contracted)>1)complete=false;
  const related=commitments.filter(c=>str(c.certameId)===id&&!/^cancelad[ao]$/.test(normalized(c.status)));
  let commitmentsComplete=true,face=0,allocated=0,ready=0,billed=0,received=0,registered=0;
  const allocatedBy=new Map<string,number>();
  for(const c of related){
   const cid=str(c.id),status=normalized(c.status),allocations=list(c.empenhoAllocations);
   if(!cid||commitmentIds.get(cid)!==1||!positive(c.value)||!["empenho recebido","pronto para faturar","faturado","recebido"].includes(status)||!Array.isArray(c.empenhoAllocations)||allocations.length!==c.empenhoAllocations.length||!allocations.length){commitmentsComplete=false;continue;}
   const invalid=allocations.some(a=>!str(a.id)||allAllocationIds.get(str(a.id))!==1||str(a.empenhoId)!==cid||!positive(a.amount)||!evidence.has(key(str(a.serviceOrderId),str(a.certameItemId))));
   const amount=allocations.reduce((sum,a)=>sum+(positive(a.amount)?cents(a.amount):0),0);
   if(invalid||amount>cents(c.value)){commitmentsComplete=false;continue;}
   for(const a of allocations){const k=key(str(a.serviceOrderId),str(a.certameItemId));allocatedBy.set(k,(allocatedBy.get(k)||0)+cents(Number(a.amount)));}
   face+=cents(c.value);allocated+=amount;registered++;if(status==="pronto para faturar")ready+=amount;if(status==="faturado")billed+=amount;if(status==="recebido")received+=amount;
  }
  if([...allocatedBy].some(([k,v])=>v>(evidence.get(k)??0)))commitmentsComplete=false;
  const confirmedExecuted=[...evidence.values()].reduce((n,v)=>n+v,0);
  // Missing/conflicting allocations prevent an actionable forecast; retain known stage subtotals only when reconciled.
  const reconciled=complete&&executionComplete&&commitmentsComplete&&Math.abs(confirmedExecuted-executed)<=1;
  const awaiting=reconciled?confirmedExecuted-allocated:null;
  const low=complete&&contracted>0&&available/contracted<=0.2;
  const needsReview=!complete||!reconciled||!datesValid||Boolean(reviewError)||!["em vigencia","proximo do vencimento","encerrado","suspenso","cancelado"].includes(normalized(contract.status));
  const dateAlert=!inactive&&((until!==null&&until<=30)||(reviewDays!==null&&reviewDays<=30));
  return [{id,name:str(contract.name)||id,client:str(contract.client),status,recordStatus:str(contract.status),start,end,until,reviewDate,reviewRef,reviewDays,reviewError,inactive,low,dateAlert,needsReview,items:items.length,verified,contracted:complete?contracted:null,reserved:complete?reserved:null,executed:complete?executed:null,available:complete?available:null,commitmentCount:related.length,registered,face:commitmentsComplete?face:null,allocated:commitmentsComplete?allocated:null,unallocated:commitmentsComplete?face-allocated:null,awaiting:awaiting!==null&&awaiting>=0?awaiting:null,ready:reconciled?ready:null,billed:reconciled?billed:null,received:reconciled?received:null}];
 });
 return {rows:rows.sort((a,b)=>Number(b.dateAlert||b.low||b.needsReview)-Number(a.dateAlert||a.low||a.needsReview)||(a.until??Infinity)-(b.until??Infinity)||a.name.localeCompare(b.name,"pt-BR")),invalidContracts,unlinkedCommitments};
}
