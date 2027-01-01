import { expandTechnicalSheet } from "./catalog-quantity-pricing.ts";
type Row=Record<string,unknown>;
const rows=(value:unknown):Row[]=>Array.isArray(value)?value:[];
const str=(v:unknown)=>typeof v==="string"?v:"";
const milli=(v:number)=>Math.round(v*1000);
const norm=(v:unknown)=>str(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
const keyOf=(productId:string,type:string,locationId:string)=>JSON.stringify([productId,type,locationId]);
const locationKey=(type:unknown,id:unknown,name:unknown)=>`${String(type || "Estoque central")}::${String(id || name || "principal")}`;
/** Same location semantics as the immutable consumption ledger, including returns. */
export function reservationLocationBalance(book:Row[],productId:string,type:string,locationId:string){
 const target=locationKey(type,locationId,"");let total=0,evidence=false;
 const ids=new Set<string>();
 for(const entry of book){
  if(entry.productId!==productId)continue;
  const transfer=entry.kind==="Transferência"||entry.movementType==="Transferência";
  const source=locationKey(entry.sourceType,entry.sourceId,entry.sourceName)===target;
  const dest=locationKey(entry.destinationType,entry.destinationId,entry.destinationName)===target;
  const impacts=transfer?source||dest:entry.sourceType?source:dest;
  if(!impacts)continue;
  const id=str(entry.id),amount=transfer?entry.transferQuantity??entry.quantity:entry.quantity;
  if(!id||ids.has(id)||typeof amount!=="number"||!Number.isFinite(amount)||Math.abs(amount)>1e9||transfer&&(amount<=0||source&&dest))return null;
  ids.add(id);evidence=true;
  total+=transfer?milli(amount)*(Number(dest)-Number(source)):milli(amount);
 }
 return evidence?total/1000:null;
}
export type ReservationRow={productId:string;name:string;unit:string;type:string;locationId:string;reserved:number;physical:number|null;available:number|null;orders:Array<{id:string;quantity:number}>};
const active=(order:Row)=>{
 const status=norm(order.status);
 if(/rascunho|cancel|finaliz/.test(status)||/^concluid[oa]$/.test(status))return false;
 return /^(agendad[oa]|reagendad[oa]|cliente confirmado|tecnico a caminho|tecnico no local|em atendimento|em andamento|em execucao|servico concluido)$/.test(status)||
  /^aguardando (material|aprovacao|retorno|assinatura)$/.test(status)&&!!str(order.date)&&!!str(order.time);
};
/** Reserve remaining demand, not already posted usage of reopened OS. A product
 * is counted once per order/location, independent of duplicate service lines. */
export function projectOrderStockReservations(orders:Row[],products:Row[],services:Row[],book:Row[]){
 const result=new Map<string,ReservationRow>(), review=new Set<string>();
 const productIds=new Map<string,Row[]>(),catalog=new Map<string,Row[]>();
 for(const p of products){const id=str(p.id);productIds.set(id,[...(productIds.get(id)||[]),p]);}
 for(const p of [...products.map((p):Row=>({...p,kind:"Produto"})),...services.map((p):Row=>({...p,kind:"Serviço"}))]){const id=str(p.id);catalog.set(id,[...(catalog.get(id)||[]),p]);}
 const idCounts=new Map<string,number>();for(const order of orders){const id=str(order.id);idCounts.set(id,(idCounts.get(id)||0)+1);}
 for(const order of orders){
  if(!active(order))continue;
  const id=str(order.id);if(!id||idCounts.get(id)!==1){review.add(id||"OS sem identificação");continue;}
  const items=rows(order.catalogItems);
  if(!items.length){review.add(id);continue;}
  const vehicle=str(order.vehicleId),type=vehicle?"Veículo":"Estoque central",locationId=vehicle;
  try{
   const definitions=items.map(item=>{
    const catalogId=str(item.id), matches=catalog.get(catalogId)||[];
    if(!catalogId||matches.length!==1)throw Error("Catálogo ambíguo");
    const definition=matches[0];
    const sheet=rows(item.technicalSheetSnapshot??definition.technicalSheet);
    return {id:catalogId,kind:str(item.kind)||str(definition.kind),technicalSheet:sheet.map(line=>({productId:str(line.productId),quantityPerUnit:Number(line.quantityPerUnit)}))};
   });
   const usage=expandTechnicalSheet(items.map(item=>({id:str(item.id),kind:str(item.kind),quantity:Number(item.quantity??1),materialsConfirmed:item.materialsConfirmed===true,actualMaterials:rows(item.actualMaterials).map(line=>({productId:str(line.productId),quantity:Number(line.quantity)}))})),definitions);
   if(!usage.length&&!items.every(item=>item.materialsConfirmed===true))review.add(id);
   if(!usage.every(line=>productIds.get(line.productId)?.length===1))throw Error("Produto sem vínculo único");
   for(const line of usage){
    const product=productIds.get(line.productId)![0];
    // Prior posting for this exact location remains consumed when a completed OS is reopened.
    const prior=book.filter(m=>m.serviceOrderId===id&&m.productId===line.productId&&/^(OS-STOCK-|CONSUMPTION-)/.test(str(m.id))&&locationKey(m.sourceType,m.sourceId,m.sourceName)===locationKey(type,locationId,""));
    if(prior.some(m=>typeof m.quantity!=="number"||!Number.isFinite(m.quantity))||new Set(prior.map(m=>m.id)).size!==prior.length){review.add(id);continue;}
    const remaining=Math.max(0,milli(line.quantity)+prior.reduce((sum,m)=>sum+milli(Number(m.quantity)),0))/1000;
    if(!remaining)continue;
    const key=keyOf(line.productId,type,locationId);
    const current=result.get(key)||{productId:line.productId,name:str(product.name)||"Produto",unit:str(product.unitOfMeasure),type,locationId,reserved:0,physical:reservationLocationBalance(book,line.productId,type,locationId),available:null,orders:[]};
    // If no book exists yet, only the exact central opening balance is a valid legacy source.
    if(current.physical===null&&!book.some(m=>m.productId===line.productId)&&!vehicle&&typeof product.stockCurrent==="number"&&Number.isFinite(product.stockCurrent)&&product.stockCurrent>=0)current.physical=product.stockCurrent;
    current.reserved=(milli(current.reserved)+milli(remaining))/1000;current.orders.push({id,quantity:remaining});
    result.set(key,current);
   }
  }catch{review.add(id);}
 }
 return {rows:[...result.values()].map(r=>({...r,available:r.physical===null?null:(milli(r.physical)-milli(r.reserved))/1000})),review:[...review]};
}
/** Do not worsen any reservation shortfall. Existing shortages remain visible,
 * but unrelated saves and corrective releases can proceed. */
export function newReservationShortfall(previous:ReservationRow[],next:ReservationRow[]){
 const old=new Map(previous.map(r=>[keyOf(r.productId,r.type,r.locationId),r]));
 for(const row of next){
  const before=old.get(keyOf(row.productId,row.type,row.locationId));
  // Unknown location evidence is not zero stock and must not authorize a new reservation.
  if(row.physical===null){if(row.reserved>(before?.reserved??0))return row;continue;}
  const debt=Math.max(0,-(row.available??0)),oldDebt=before?.available==null?0:Math.max(0,-before.available);
  if(before?.physical===null&&row.reserved<=before.reserved&&row.physical>=0)continue;
  if(debt>oldDebt+1e-9)return row;
 }
 return null;
}
