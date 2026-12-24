import {validAgendaDate,shiftAgendaDate} from "./agenda-calendar.ts";
type Row=Record<string,unknown>;
type Demand={os:number;undated:number;work:number;ordered:number;arriving:number;firstDue:string;references:Set<string>;estimated:boolean};
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
const norm=(v:unknown)=>str(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const qty=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1e9;
const positive=(v:unknown):v is number=>qty(v)&&v>0;
const finiteStock=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=1e9;
const rounded=(v:number)=>Math.round(v*1000)/1000;
const list=(v:unknown):Row[]=>Array.isArray(v)?v.filter((r):r is Row=>Boolean(r&&typeof r==="object"&&!Array.isArray(r))):[];
const ids=(rows:Row[])=>{const m=new Map<string,number>();for(const r of rows)if(str(r.id))m.set(str(r.id),(m.get(str(r.id))||0)+1);return m;};
const orderOpen=new Set(["aberta","agendada","cliente confirmado","tecnico a caminho","tecnico no local","em andamento","em atendimento","em execucao","em deslocamento","aguardando material","aguardando aprovacao","aguardando retorno","reagendada"]);
const workOpen=new Set(["aberta","ativo","ativa","em planejamento","planejamento","planejada","em andamento","em execucao","em andamento / execucao","aguardando material","pendente","iniciada","agendada"]);
const inTransit=new Set(["enviada ao fornecedor","aguardando entrega","recebida parcialmente"]);
const closed=(r:Row)=>/^(?:os )?(?:concluid[ao]|cancelad[ao]|finalizad[ao]|entregue|encerrad[ao]|faturad[ao]|pag[ao]|rascunho|servico concluido|aguardando assinatura|inativ[ao])$/.test(norm(r.status));
const newDemand=():Demand=>({os:0,undated:0,work:0,ordered:0,arriving:0,firstDue:"",references:new Set(),estimated:false});
export function procurementReadiness(products:Row[],services:Row[],orders:Row[],works:Row[],purchases:Row[],ledger:Row[],today:string,horizon=30){
 if(!validAgendaDate(today)||![7,30,60].includes(horizon))throw Error("Período inválido.");
 const until=shiftAgendaDate(today,horizon),catalog=[...products,...services],catalogIds=ids(catalog);
 const activeProducts=products.filter(p=>str(p.id)&&catalogIds.get(str(p.id))===1&&!/inativ|cancelad|excluid/.test(norm(p.status))&&norm(p.kind)!=="servico");
 const productsById=new Map(activeProducts.map(p=>[str(p.id),p]));
 const servicesById=new Map(services.filter(s=>catalogIds.get(str(s.id))===1&&!/inativ|cancelad|excluid/.test(norm(s.status))).map(s=>[str(s.id),s]));
 const demands=new Map(activeProducts.map(p=>[str(p.id),newDemand()]));
 const coverage={orders:0,ordersIncomplete:0,ordersUndated:0,ordersOutside:0,works:0,worksIncomplete:0,purchases:0,purchasesIncomplete:0,purchasesUndated:0,catalogConflicts:products.length-activeProducts.length};
 // Confirmed consumption already reduced stock: avoid charging it again if the OS was reopened.
 const movements=new Map<string,Map<string,number>>(),badMovementOrders=new Set<string>(),movementIds=ids(ledger);
 for(const move of ledger){
  const id=str(move.serviceOrderId);if(!id||!/^(OS-STOCK-|CONSUMPTION-)/.test(str(move.id)))continue;
  const p=str(move.productId),q=move.quantity;
  if(movementIds.get(str(move.id))!==1||!p||!finiteStock(q)){badMovementOrders.add(id);continue;}
  const map=movements.get(id)||new Map<string,number>();map.set(p,(map.get(p)||0)-q);movements.set(id,map);
 }
 const orderIds=ids(orders);
 for(const order of orders){
  if(closed(order))continue;
  if(!orderOpen.has(norm(order.status))){coverage.ordersIncomplete++;continue;}
  const orderId=str(order.id),date=str(order.date);
  if(validAgendaDate(date)&&date>until){coverage.ordersOutside++;continue;}
  if(!orderId||orderIds.get(orderId)!==1||badMovementOrders.has(orderId)){coverage.ordersIncomplete++;continue;}
  coverage.orders++;
  const dated=validAgendaDate(date);if(!dated)coverage.ordersUndated++;
  const items=list(order.catalogItems),totals=new Map<string,number>();let incomplete=!items.length,estimated=false;
  if(Array.isArray(order.catalogItems)&&items.length!==order.catalogItems.length)incomplete=true;
  const add=(p:string,q:unknown)=>{if(!productsById.has(p)||!qty(q)){incomplete=true;return;}if(q>0)totals.set(p,(totals.get(p)||0)+q);};
  for(const item of items){
   const id=str(item.id),quantity=item.quantity;
   if(!positive(quantity)){incomplete=true;continue;}
   if(item.materialsConfirmed===true){
    if(!Array.isArray(item.actualMaterials)||list(item.actualMaterials).length!==item.actualMaterials.length){incomplete=true;continue;}
    for(const m of list(item.actualMaterials))add(str(m.productId),m.quantity);
    continue;
   }
   if(item.technicalSheetSnapshot!==undefined&&!Array.isArray(item.technicalSheetSnapshot)){incomplete=true;continue;}
   const definition=productsById.get(id)||servicesById.get(id),snapshot=Array.isArray(item.technicalSheetSnapshot);
   const raw=snapshot?item.technicalSheetSnapshot:definition?.technicalSheet;
   const sheet=list(raw);
   if(Array.isArray(raw)&&sheet.length!==raw.length){incomplete=true;continue;}
   if(sheet.length){
    if(!snapshot)estimated=true;
    for(const m of sheet){if(!positive(m.quantityPerUnit)){incomplete=true;continue;}add(str(m.productId),m.quantityPerUnit*quantity);}
   }else if(norm(item.kind)==="produto"&&productsById.has(id))add(id,quantity);
   else incomplete=true; // service without composition cannot prove zero material demand
  }
  const prior=movements.get(orderId)||new Map<string,number>();
  for(const [id,q] of totals){
   const consumed=prior.get(id)||0;
   if(consumed<0||consumed>q+0.001){incomplete=true;continue;}
   const remaining=rounded(Math.max(0,q-consumed));if(!remaining)continue;
   const d=demands.get(id)!;if(dated){d.os+=remaining;if(!d.firstDue||date<d.firstDue)d.firstDue=date;}else d.undated+=remaining;
   d.references.add(orderId);d.estimated||=estimated;
  }
  if(incomplete)coverage.ordersIncomplete++;
 }
 const workIds=ids(works);
 for(const work of works){
  if(closed(work))continue;
  const id=str(work.id),items=list(work.catalogItems??work.items??work.purchaseItems);
  if(!id||workIds.get(id)!==1||!workOpen.has(norm(work.status))||!items.length){coverage.worksIncomplete++;continue;}
  coverage.works++;let incomplete=false;
  // Only explicit product links; the gross work estimate is kept apart from OS to prevent double-counting.
  const totals=new Map<string,number>();
  for(const item of items){if(norm(item.kind)==="servico"||norm(item.kind)==="custo adicional")continue;const p=str(item.productId)||str(item.id);
   if(!productsById.has(p)||!positive(item.quantity)){incomplete=true;continue;}
   totals.set(p,(totals.get(p)||0)+item.quantity);
  }
  for(const [p,q] of totals){const d=demands.get(p)!;d.work+=q;d.references.add(id);}
  if(incomplete)coverage.worksIncomplete++;
 }
 const purchaseIds=ids(purchases);
 for(const purchase of purchases){
  if(!inTransit.has(norm(purchase.status)))continue;
  const id=str(purchase.id),items=list(purchase.purchaseItems).filter(i=>!["servico","custo adicional"].includes(norm(i.kind)));
  if(!id||purchaseIds.get(id)!==1||purchase.approvalRequired===true&&norm(purchase.approvalStatus)!=="aprovado"||!items.length||!Array.isArray(purchase.purchaseItems)){coverage.purchasesIncomplete++;continue;}
  const itemIds=ids(items),receipts=list(purchase.receiptHistory),receiptIds=ids(receipts),received=new Map<string,number>();
  let invalid=norm(purchase.status)==="recebida parcialmente"&&!receipts.length||purchase.receiptHistory!==undefined&&!Array.isArray(purchase.receiptHistory);
  if(Array.isArray(purchase.receiptHistory)&&receipts.length!==purchase.receiptHistory.length)invalid=true;
  for(const rc of receipts){
   const lines=list(rc.items),keys=new Set<string>();
   if(!str(rc.id)||receiptIds.get(str(rc.id))!==1||!Array.isArray(rc.items)||lines.length!==rc.items.length){invalid=true;break;}
   for(const line of lines){
    const key=str(line.itemId),match=items.find(i=>str(i.id)===key);
    if(!match||keys.has(key)||itemIds.get(key)!==1||!positive(line.quantity)||!str(match.productId)||str(line.productId)!==str(match.productId)){invalid=true;break;}
    keys.add(key);received.set(key,(received.get(key)||0)+line.quantity);
   }
  }
  if(invalid||items.some(i=>!str(i.id)||itemIds.get(str(i.id))!==1||!productsById.has(str(i.productId))||!positive(i.quantity)||(received.get(str(i.id))||0)>i.quantity+0.000001)){coverage.purchasesIncomplete++;continue;}
  coverage.purchases++;const delivery=str(purchase.date);
  if(!validAgendaDate(delivery)||delivery<today)coverage.purchasesUndated++;
  for(const i of items){const d=demands.get(str(i.productId))!,remaining=rounded(Number(i.quantity)-(received.get(str(i.id))||0));if(remaining<=0)continue;d.ordered+=remaining;d.references.add(id);
   if(validAgendaDate(delivery)&&delivery>=today&&delivery<=until&&(!d.firstDue||delivery<=d.firstDue))d.arriving+=remaining;
  }
 }
 const rows=activeProducts.map(product=>{
  const id=str(product.id),d=demands.get(id)!,stock=finiteStock(product.stockCurrent)?product.stockCurrent:null;
  const min=qty(product.stockMin)?product.stockMin:null;
  const rawReserved=product.stockReserved??product.reservedStock??product.reserved;
  const reserved=rawReserved===undefined||rawReserved===null?null:qty(rawReserved)?rawReserved:null;
  const demand=rounded(d.os),target=min??0;
  const lower=stock!==null?rounded(Math.max(0,target+Math.max(demand,reserved??0)-stock)):null;
  const upper=stock!==null?rounded(Math.max(0,target+demand+(reserved??0)-stock)):null;
  const afterArrivals=upper===null?null:rounded(Math.max(0,upper-d.arriving));
  const issue=stock===null||min===null||reserved===null||d.estimated;
  return {id,name:str(product.name)||id,unit:str(product.unitOfMeasure)||"unidade do cadastro",stock,min,reserved,os:demand,undated:rounded(d.undated),work:rounded(d.work),ordered:rounded(d.ordered),arriving:rounded(d.arriving),firstDue:d.firstDue,lower,upper,afterArrivals,issue,references:[...d.references].slice(0,8),estimated:d.estimated};
 }).sort((a,b)=>(b.upper??-1)-(a.upper??-1)||a.name.localeCompare(b.name,"pt-BR"));
 return {today,until,coverage,rows};
}
