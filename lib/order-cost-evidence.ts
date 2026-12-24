import {orderCostEntryHistory} from "./order-cost-entries.ts";
type Row=Record<string,unknown>;
const number=(v:unknown):number|null=>typeof v==="number"&&Number.isFinite(v)&&v>=0?v:null;
const money=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;
export function orderCostEvidence(order:Row,catalog:Row[],ledger:Row[],entries:Row[]=[]){
 const id=String(order.id||""),items=Array.isArray(order.catalogItems)?order.catalogItems as Row[]:[];
 const planned=items.map(item=>{const matches=catalog.filter(row=>row.id===item.id&&row.kind===item.kind);const cost=matches.length===1?number(matches[0].cost):null;const quantity=number(item.quantity??1);return cost!==null&&cost>0&&quantity!==null?money(cost*quantity):null;});
 const plannedReference=items.length&&planned.every(v=>v!==null)?money(planned.reduce<number>((sum,v)=>sum+(v??0),0)):null;
 const movements=ledger.filter(row=>row.serviceOrderId===id&&/^(OS-STOCK-|CONSUMPTION-)/.test(String(row.id||"")));
 const withdrawals=movements.filter(m=>typeof m.quantity==="number"&&m.quantity<0);
 const reversal=movements.some(m=>typeof m.quantity!=="number"||!Number.isFinite(m.quantity)||m.quantity>0);
 const valued=withdrawals.filter(m=>Number.isSafeInteger(m.unitCostReferenceCents)&&Number(m.unitCostReferenceCents)>0);
 const valuedTotal=money(valued.reduce((sum,m)=>sum+(-Number(m.quantity))*Number(m.unitCostReferenceCents)/100,0));
 const ledgerComplete=withdrawals.length>0&&!reversal&&valued.length===withdrawals.length;
 const history=orderCostEntryHistory(entries,id),entry=history.latest;
 const manual=history.conflict?null:entry?(entry.materialMode==="manual"?entry.amounts.materialCost:null):number(order.materialCost);
 const materials=ledgerComplete?valuedTotal:manual;
 const materialSource=ledgerComplete?"Baixas valorizadas":manual!==null?(entry?"Apontamento financeiro completo":"Custo material registrado na OS"):"Sem custo material completo";
 const discrepancy=ledgerComplete&&manual!==null&&Math.abs(manual-valuedTotal)>0.01;
 const recorded=(key:"laborCost"|"travelCost"|"otherCosts"|"commission")=>history.conflict?null:entry?entry.amounts[key]:number(order[key]);
 const labor=recorded("laborCost"),travel=recorded("travelCost"),other=recorded("otherCosts"),commission=recorded("commission");
 const revenue=order.noCharge===true?0:number(order.total)&&Number(order.total)>0?Number(order.total):/autorizada|emitida/i.test(String(order.nfseStatus||""))&&number(order.nfseValue)!==null?number(order.nfseValue):null;
 const parts=[materials,labor,travel,other,commission],identified=money(parts.reduce<number>((sum,v)=>sum+(v??0),0));
 const complete=parts.every(v=>v!==null)&&!discrepancy&&!history.conflict;
 const start=Date.parse(String(order.checkInAt||"")),end=Date.parse(String(order.checkOutAt||""));
 const elapsedHours=Number.isFinite(start)&&Number.isFinite(end)&&end>=start?(end-start)/3600000:null;
 const result=complete&&revenue!==null?money(revenue-identified):null;
 const snapshot=order.plannedCostSnapshot as Row|undefined;const originalEstimate=snapshot?.source==="catalog-at-creation"?number(snapshot.amount):null;
 return {entry,entryConflict:history.conflict,entryHistory:history.entries,materialLedgerComplete:ledgerComplete,originalEstimate,variance:originalEstimate!==null&&complete?money(identified-originalEstimate):null,plannedReference,materials,materialSource,discrepancy,reversal,unvalued:withdrawals.length-valued.length,valuablePartial:valuedTotal,labor,travel,other,commission,revenue,identified,complete,elapsedHours,result,margin:result!==null&&revenue!==null&&revenue>0?money(result/revenue*100):null};
}

/** Frozen estimate from the catalog at OS creation, not reconstructed for old orders. */
export function snapshotOrderCost(order:Row,catalog:Row[],at:string){
 const evidence=orderCostEvidence(order,catalog,[]);
 return evidence.plannedReference===null?null:{amount:evidence.plannedReference,at,source:"catalog-at-creation" as const};
}
