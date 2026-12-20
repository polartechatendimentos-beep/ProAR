import {consolidatePurchaseSuggestions,type StockDemand} from "./predictive-stock.ts";type R=Record<string,unknown>;const n=(v:unknown)=>Number(v)||0;
const openRecord=(r:R)=>!/conclu|cancel|finaliz|entregue/i.test(String(r.status??""));

/** Saída média diária de cada produto no livro de estoque nos últimos `days` dias (item 69). */
export function stockConsumption(book:R[]=[],now=new Date(),days=90){
 const end=now.getTime();const out=new Map<string,number>();
 if(!Number.isFinite(end)||!Number.isFinite(days)||days<=0)return out;
 const since=end-days*86_400_000;
 for(const m of book){const q=n(m.quantity);const at=Date.parse(String(m.createdAt??m.date??""));if(!Number.isFinite(q)||!(q<0)||!Number.isFinite(at)||at<since||at>end||/transfer/i.test(String(m.movementType??m.kind??"")))continue;const id=String(m.productId??"");if(id)out.set(id,(out.get(id)||0)-q);}
 return new Map([...out].map(([id,total])=>[id,total/days]));
}

export function validStockHorizon(value:unknown):value is number{return typeof value==="number"&&Number.isInteger(value)&&value>=1&&value<=180;}

export function deriveStockDemand(products:R[],serviceOrders:R[]=[],works:R[]=[],book:R[]=[],now=new Date(),horizonDays=30):StockDemand[]{
 if(!validStockHorizon(horizonDays))return [];
 const daily=stockConsumption(book,now);
 const horizonEnd=now.getTime()+horizonDays*86_400_000;
 return products.filter(p=>String(p.kind??"Produto")!=="Serviço"&&!/inativ/i.test(String(p.status??""))).map(p=>{const productId=String(p.id??p.code??"");
  // Demanda agendada: só OS e obras em aberto (concluídas já baixaram o estoque).
  const scheduledDemand=[...serviceOrders,...works].filter(r=>{const scheduled=Date.parse(String(r.date??r.scheduledAt??""));return openRecord(r)&&(!Number.isFinite(scheduled)||scheduled<=horizonEnd);}).reduce((sum,r)=>{const items=Array.isArray(r.catalogItems)?r.catalogItems:Array.isArray(r.items)?r.items:[];return sum+(items as R[]).filter(i=>i.kind!=="Serviço"&&String(i.productId??i.id)===productId).reduce((s,i)=>s+Math.max(0,n(i.quantity)),0)},0);
  // Consumo previsto dos prazo informado pelo ritmo dos últimos 90.
  const consumption=Math.round((daily.get(productId)||0)*horizonDays*100)/100;
  return{productId,name:String(p.name??p.description??productId),available:n(p.stockCurrent??p.stock),reserved:n(p.stockReserved??p.reservedStock??p.reserved),minimum:n(p.stockMin??p.minimumStock??p.minimum),scheduledDemand:scheduledDemand+consumption,horizonDays}}).filter(x=>x.productId);
}
export function predictivePurchaseList(products:R[],serviceOrders:R[]=[],works:R[]=[],book:R[]=[],now=new Date(),horizonDays=30){return consolidatePurchaseSuggestions(deriveStockDemand(products,serviceOrders,works,book,now,horizonDays));}
