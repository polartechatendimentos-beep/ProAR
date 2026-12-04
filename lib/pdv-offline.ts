import {normalizePdvPriceTable,resolvePdvUnitPrice,type PdvPriceTable} from "./pdv-price-tables.ts";
import {PDV_TERM_METHOD,type PdvTerms,pdvMethods,pdvTermsFrom,pdvTermSchedule,summarizePdvPayments} from "./pdv-payments.ts";
export {pdvMethods} from "./pdv-payments.ts";

export const PDV_REVIEW_STATUS="Aguardando conferência";
export const pdvNeedsReview=(status:unknown)=>status===PDV_REVIEW_STATUS;
export const pdvDraftIdValid=(id:unknown):id is string=>typeof id==="string"&&/^PDV-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
export const pdvDraftKey=(companyId:string,username:string)=>`proar:pdv-drafts:v1:${encodeURIComponent(companyId)}:${encodeURIComponent(username)}`;
export const newPdvDraftId=()=>`PDV-${crypto.randomUUID()}`;
type DraftLine={id:string;quantity:number;unitPrice:number;priceOverride?:true;priceOverrideReason?:string};
export const PDV_MAX_UNIT_PRICE=10_000_000;
export const PDV_PRICE_PERMISSION="comercial.preco.alterar";
export const PDV_PRICE_REASON_MIN=8;
export const PDV_PRICE_REASON_MAX=240;
export function normalizePdvPriceOverrideReason(raw:unknown):string {
  const reason=typeof raw==="string"?raw.replace(/\s+/g," ").trim():"";
  return reason.length>=PDV_PRICE_REASON_MIN&&reason.length<=PDV_PRICE_REASON_MAX?reason:"";
}
export const validPdvUnitPrice=(value:unknown):value is number=>typeof value==="number"&&Number.isFinite(value)&&value>0&&value<=PDV_MAX_UNIT_PRICE&&Math.abs(Math.round(value*100)-value*100)<0.002;
type DraftPayment={method:string;amount:number};
export type PdvProposal={items:DraftLine[];customerId:string;structureId:string;discount:number;paymentMethod:string;plannedPayments?:DraftPayment[];terms?:PdvTerms;priceTable?:PdvPriceTable};
export type PdvDraft<T>={id:string;updatedAt:string;form:T;proposal:PdvProposal;attempted:boolean};

export function readPdvDrafts<T>(storage:Pick<Storage,"getItem">, key:string):PdvDraft<T>[] {
  const raw=storage.getItem(key);
  if(!raw)return [];
  const parsed:unknown=JSON.parse(raw);
  if(!Array.isArray(parsed)||!parsed.every(item=>item&&pdvDraftIdValid(item.id)&&item.proposal&&item.form))throw Error("Não foi possível ler os rascunhos do PDV.");
  return parsed;
}
export function storePdvDraft<T>(storage:Pick<Storage,"getItem"|"setItem">,key:string,draft:PdvDraft<T>|null,id:string) {
  const current=readPdvDrafts<T>(storage,key);
  const previous=current.find(item=>item.id===id);
  if(draft&&previous?.attempted&&JSON.stringify(previous.proposal)!==JSON.stringify(draft.proposal))throw Error("Há um envio pendente. Confira o resultado antes de editar.");
  const next=current.filter(item=>item.id!==id);
  if(draft)next.unshift(draft);
  if(next.length>100)throw Error("Limite de 100 rascunhos neste navegador. Sincronize ou descarte um antes de criar outro.");
  storage.setItem(key,JSON.stringify(next));
  return next;
}
export function pdvDraftCommand(draft:{id:string;proposal:PdvProposal}){
  return {action:"pdv-sync-draft",recordId:draft.id,idempotencyKey:draft.id,data:{...draft.proposal}};
}
type PdvRecord=Record<string,unknown>;
export class PdvDraftValidationError extends Error{readonly code="PDV_DRAFT_REVIEW"}
const identifier=(value:unknown)=>typeof value==="string"&&value.length<=150?value:"";
const money=(value:number)=>Math.round(value*100);
export function validatePdvProposal(data:PdvRecord,customers:PdvRecord[],products:PdvRecord[],services:PdvRecord[],structures:PdvRecord[],canOverridePrice=false){
  const reject=(message:string):never=>{throw new PdvDraftValidationError(message)};
  if(!Array.isArray(data.items)||data.items.length<1||data.items.length>100)throw new PdvDraftValidationError("Informe entre 1 e 100 itens no pedido.");
  const customerId=identifier(data.customerId),structureId=identifier(data.structureId);
  const customer=customerId?customers.find(item=>item.id===customerId):undefined;
  if(data.customerId&&(!customer||customer.status==="Inativo"||customer.financialStatus==="Bloqueado"))reject("Confira o cliente no cadastro atual antes de sincronizar.");
  const structure=structureId?structures.find(row=>row.id===structureId):undefined;
  if(data.structureId&&(!customer||!structure||structure.status==="Inativo"||(structure.customerId ? structure.customerId!==customer.id : structure.client!==customer.name)))reject("A unidade não pertence ao cadastro atual do cliente. Confira o local.");
  const priceTable=normalizePdvPriceTable(data.priceTable);
  if(!priceTable)throw new PdvDraftValidationError("Tabela de preços inválida. Selecione uma opção do catálogo.");
  const items=data.items;
  const seen=new Set<string>();
  const purchaseItems=items.map(raw=>{
    const item=raw as PdvRecord|null;
    const id=identifier(item?.id);
    const quantity=Number(item?.quantity);
    if(!id||seen.has(id)||!Number.isFinite(quantity)||quantity<=0||quantity>1_000_000||Math.abs(Math.round(quantity*1000)-quantity*1000)>1e-6)reject("Item ou quantidade inválida. Confira o pedido.");
    seen.add(id);
    const record=products.find(row=>row.id===id&&row.kind==="Produto")??services.find(row=>row.id===id&&row.kind==="Serviço");
    if(!record||record.status==="Inativo")throw new PdvDraftValidationError("Um item não está mais disponível. Confira o catálogo atualizado.");
    const base=Number(record.value??0);
    if(!Number.isFinite(base)||base<0||base>10_000_000)reject("Preço indisponível no catálogo atual.");
    const pricing=resolvePdvUnitPrice(record,quantity,priceTable);
    if(item?.priceOverride===true){
      if(record.kind!=="Produto"||!canOverridePrice)reject("Seu perfil não pode alterar o preço deste produto. Restaure o valor do catálogo ou solicite liberação.");
      const override=item.unitPrice;
      if(!validPdvUnitPrice(override))throw new PdvDraftValidationError("Informe um preço unitário positivo, com até duas casas decimais.");
      const reason=normalizePdvPriceOverrideReason(item.priceOverrideReason);
      if(!reason)reject(`Informe o motivo do ajuste de preço (${PDV_PRICE_REASON_MIN} a ${PDV_PRICE_REASON_MAX} caracteres).`);
      return {id,productId:id,description:String(record.name??id),quantity,unitValue:money(override)/100,kind:record.kind,priceRule:"Preço ajustado no PDV",priceOverride:true as const,catalogUnitValue:money(pricing.unitPrice)/100,priceOverrideReason:reason};
    }
    if(typeof item?.unitPrice!=="number"||!Number.isFinite(item.unitPrice)||money(item.unitPrice)!==money(pricing.unitPrice))reject("Preço do catálogo mudou. Recarregue os preços do rascunho e confira o total.");
    return {id,productId:id,description:String(record.name??id),quantity,unitValue:money(pricing.unitPrice)/100,kind:record.kind,priceRule:pricing.priceRule};
  });
  const subtotal=purchaseItems.reduce((sum,row)=>sum+money(row.unitValue*row.quantity),0);
  const discount=typeof data.discount==="number"?money(data.discount):-1;
  if(!Number.isSafeInteger(subtotal)||!Number.isSafeInteger(discount)||discount<0||discount>subtotal)reject("O desconto excede o total ou está inválido.");
  const paymentMethod=pdvMethods.some(method=>method===data.paymentMethod)?String(data.paymentMethod):"";
  if(!paymentMethod)reject("Informe a forma de pagamento pretendida.");
  const value=(subtotal-discount)/100;
  const rawPayments=data.plannedPayments===undefined?[]:data.plannedPayments;
  const summary=summarizePdvPayments(rawPayments,value);
  if(!Array.isArray(rawPayments)||!summary.valid||summary.overpaid)throw new PdvDraftValidationError("Confira as formas de pagamento pretendidas e os valores antes de sincronizar.");
  if ((paymentMethod===PDV_TERM_METHOD||summary.deferred>0)&&!customer) reject("Selecione um cliente cadastrado para vender a prazo.");
  // A rascunho can be incomplete; preserve the entered amounts, not net amounts or receipt claims.
  const terms = paymentMethod===PDV_TERM_METHOD||summary.deferred>0 ? pdvTermsFrom(data.terms) : undefined;
  if (terms===null || (terms&&summary.deferred>0&&!pdvTermSchedule(summary.deferred,terms).length)) reject("Confira o número de parcelas e os dias de vencimento da venda a prazo.");
  const plannedPayments=rawPayments.flatMap(item=>item.amount>0?[{method:String(item.method),amount:money(item.amount)/100,status:"Não verificado"}]:[]);
  if((paymentMethod==="Boleto"||plannedPayments.some(item=>item.method==="Boleto"))&&customer&&Number(customer.creditLimit||0)>0&&Number(customer.balancePosted||0)+value>Number(customer.creditLimit))reject("Limite de crédito excedido para o pedido.");
  return {client:String(customer?.name||"Consumidor final"),...(customer?{customerId}:{}),...(structure?{structureId,unit:String(structure.name??"")}:{}),purchaseItems,priceTable,subtotal:subtotal/100,discount:discount/100,paymentMethod,pdvPaymentIntent:plannedPayments,...(terms?{pdvTerms:terms}:{}),value};
}
export const enteredPdvPayments=(payments:DraftPayment[])=>payments.filter(item=>pdvMethods.some(method=>method===item.method)&&Number.isFinite(item.amount)&&item.amount>=0).map(({method,amount})=>({method,amount}));

export const PDV_CART_BACKUP_TTL=48*60*60*1000;
export type PdvCartBackup={id:string;updatedAt:number;priceTable:PdvPriceTable;lines:{id:string;quantity:number}[]};
type PdvBackupStorage=Pick<Storage,"length"|"key"|"getItem"|"setItem"|"removeItem">;
export function pdvCartBackupPrefix(draftStoreKey:string){
  if(!/^proar:pdv-drafts:v1:[^:]+:[^:]+$/.test(draftStoreKey))throw new Error("Escopo do PDV indisponível.");
  return draftStoreKey.replace(":pdv-drafts:v1:",":pdv-cart-backup:v1:")+":";
}
function cleanBackupLines(lines:unknown){
  if(!Array.isArray(lines)||!lines.length||lines.length>100)throw new Error("Carrinho fora dos limites para recuperação.");
  const ids=new Set<string>();
  return lines.map(line=>{
    const id=identifier(line?.id),quantity=line?.quantity;
    if(!id||ids.has(id)||typeof quantity!=="number"||!Number.isFinite(quantity)||quantity<=0||quantity>1_000_000||Math.abs(Math.round(quantity*1000)-quantity*1000)>1e-6)throw new Error("Item inválido para recuperação.");
    ids.add(id);return {id,quantity};
  });
}
export function readPdvCartBackups(storage:PdvBackupStorage,prefix:string,now=Date.now()){
  const result:PdvCartBackup[]=[];
  for(let i=0;i<storage.length;i++){
    const key=storage.key(i);
    if(!key?.startsWith(prefix))continue;
    const id=key.slice(prefix.length);
    if(!pdvDraftIdValid(id))continue;
    try{
      const raw=JSON.parse(storage.getItem(key)||"null"),table=normalizePdvPriceTable(raw?.priceTable),stamp=raw?.updatedAt;
      if(!table||typeof stamp!=="number"||!Number.isSafeInteger(stamp)||stamp>now||now-stamp>=PDV_CART_BACKUP_TTL||raw.id!==id)continue;
      result.push({id,updatedAt:stamp,priceTable:table,lines:cleanBackupLines(raw.lines)});
    }catch{/* A malformed backup must not hide valid backups or stop checkout. */}
  }
  return result.sort((a,b)=>b.updatedAt-a.updatedAt||a.id.localeCompare(b.id));
}
export function writePdvCartBackup(storage:PdvBackupStorage,prefix:string,id:string,lines:unknown,priceTable:unknown,now=Date.now()){
  if(!pdvDraftIdValid(id))throw new Error("Identificador de recuperação inválido.");
  const table=normalizePdvPriceTable(priceTable);
  if(!table)throw new Error("Tabela de preços inválida.");
  const backup:PdvCartBackup={id,updatedAt:now,lines:cleanBackupLines(lines),priceTable:table};
  // Never serialize client, financial status, payment details, or price override fields.
  storage.setItem(prefix+id,JSON.stringify(backup));
  return backup;
}
export function removePdvCartBackup(storage:Pick<Storage,"removeItem">,prefix:string,id:string){
  if(pdvDraftIdValid(id))storage.removeItem(prefix+id);
}
export function purgeExpiredPdvCartBackups(storage:PdvBackupStorage,prefix:string,now=Date.now()){
  const remove:string[]=[];
  for(let i=0;i<storage.length;i++){
    const key=storage.key(i);if(!key?.startsWith(prefix)||!pdvDraftIdValid(key.slice(prefix.length)))continue;
    try{const stamp=JSON.parse(storage.getItem(key)||"null")?.updatedAt;if(typeof stamp==="number"&&now-stamp>=PDV_CART_BACKUP_TTL)remove.push(key);}catch{/* preserve unexpected raw data */}
  }
  for(const key of remove)storage.removeItem(key);
}
