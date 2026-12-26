type Row=Record<string,unknown>;
const str=(v:unknown)=>typeof v==="string"?v:"";
const finite=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=1e9;
const norm=(v:unknown)=>str(v).trim().toLocaleLowerCase("pt-BR");
export function workStockLocations(works:Row[]){
 const ids=new Map<string,number>();
 for(const work of works){const id=str(work.id);if(id)ids.set(id,(ids.get(id)??0)+1);}
 return works.filter(work=>str(work.id)&&ids.get(str(work.id))===1);
}
/** Reconcile only entries posted to the exact ERP work ID. Name matches are never balances. */
export function inspectWorkLocatedStock(works:Row[],ledger:Row[],locationId:string,productId:string){
 const work=workStockLocations(works).find(row=>row.id===locationId);
 if(!work||!productId)return {status:"unlinked" as const,balance:null,movements:0};
 const ids=new Map<string,number>();for(const move of ledger){const id=str(move.id);if(id)ids.set(id,(ids.get(id)??0)+1);}
 let total=0,movements=0,bad=false;
 const exact=(type:unknown,id:unknown)=>type==="Obra"&&id===locationId;
 const partial=(type:unknown,id:unknown,name:unknown)=>type==="Obra"&&!str(id)&&!!norm(work.name)&&norm(name)===norm(work.name);
 for(const move of ledger){
  if(move.productId!==productId)continue;
  const source=exact(move.sourceType,move.sourceId),destination=exact(move.destinationType,move.destinationId);
  if(partial(move.sourceType,move.sourceId,move.sourceName)||partial(move.destinationType,move.destinationId,move.destinationName))bad=true;
  if(!source&&!destination)continue;
  const id=str(move.id);
  if(!id||ids.get(id)!==1){bad=true;continue;}
  const transfer=move.kind==="Transferência"||move.movementType==="Transferência";
  if(transfer){
   const q=move.transferQuantity??move.quantity;
   if(!finite(q)||q<=0||source&&destination){bad=true;continue;}
   total+=(destination?q:0)-(source?q:0);
  }else{
   if(!finite(move.quantity)||str(move.sourceType)&&!source&&destination||source&&destination){bad=true;continue;}
   total+=move.quantity;
  }
  movements++;
 }
 if(bad||!Number.isFinite(total)||total<-1e-8)return {status:"review" as const,balance:null,movements};
 if(!movements)return {status:"noEvidence" as const,balance:null,movements:0};
 return {status:"recorded" as const,balance:Math.max(0,Math.round(total*1000)/1000),movements};
}
