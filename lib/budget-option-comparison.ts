// Internal comparison only; this does not create a public multiprice proposal.
import {budgetApprovalRequirement} from "./budget-approval-risk.ts";
import {quoteMarginWarnings} from "./catalog-operational-costs.ts";
import type {CatalogMarginInput} from "./catalog-margin-audit.ts";
export const optionTiers=[{id:"bom",label:"Bom"},{id:"melhor",label:"Melhor"},{id:"otimo",label:"Ótimo"}] as const;
export type OptionTier=(typeof optionTiers)[number]["id"];
export type OptionLine={id:string;productId?:string;description:string;quantity:number;unitValue:number;discountPercent?:number;kind?:string;unitOfMeasure?:string};
export type OptionDraft<T extends OptionLine=OptionLine>={tier:OptionTier;scope:string;description:string;items:T[];discount:number;surcharge:number;subtotal:number;total:number;fingerprint:string};
const cents=(v:number)=>Math.round(v*100);
const money=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&Number.isSafeInteger(cents(v))&&Math.abs(v*100-cents(v))<1e-5;
export function optionTermsFingerprint<T extends OptionLine>(scope:string,items:readonly T[],discount:number,surcharge:number){
 return JSON.stringify([scope,items.map(item=>[item.id,item.productId,item.description,item.quantity,item.unitValue,item.discountPercent??0,item.kind,item.unitOfMeasure]),discount,surcharge]);
}
export function captureBudgetOption<T extends OptionLine>(input:{tier:OptionTier;scope:string;description:string;items:readonly T[];discount:number;surcharge:number;confirmedFingerprint:string}):{ok:true;option:OptionDraft<T>}|{ok:false;error:string}{
 if(!optionTiers.some(tier=>tier.id===input.tier)||!input.scope.trim()||!input.items.length||input.items.length>200)return {ok:false,error:"Selecione o cliente e adicione itens da opção."};
 if(input.description.trim().length>300)return {ok:false,error:"Descrição da opção: até 300 caracteres."};
 if(!money(input.discount)||!money(input.surcharge)||input.items.some(line=>!line.id?.trim()||!line.description?.trim()||typeof line.quantity!=="number"||!Number.isFinite(line.quantity)||line.quantity<=0||Math.abs(line.quantity*1000-Math.round(line.quantity*1000))>1e-6||!money(line.unitValue)||line.discountPercent!==undefined&&(!money(line.discountPercent)||line.discountPercent>100))||new Set(input.items.map(line=>line.id)).size!==input.items.length)return {ok:false,error:"Confira itens, quantidades, preços e descontos. Não é permitido presumir valores ausentes."};
 const subtotal=input.items.reduce((sum,line)=>sum+line.quantity*line.unitValue*(1-(line.discountPercent??0)/100),0);
 const value=cents(subtotal-input.discount+input.surcharge);
 if(!Number.isSafeInteger(cents(subtotal))||!Number.isSafeInteger(value)||value<=0||input.discount>subtotal)return {ok:false,error:"O total precisa ser positivo e o desconto não pode exceder o subtotal."};
 const fingerprint=optionTermsFingerprint(input.scope,input.items,input.discount,input.surcharge);
 if(input.confirmedFingerprint!==fingerprint)return {ok:false,error:"Confirme os valores comerciais atuais da composição."};
 return {ok:true,option:{tier:input.tier,scope:input.scope,description:input.description.trim(),items:input.items.map(line=>({...line})),discount:input.discount,surcharge:input.surcharge,subtotal:cents(subtotal)/100,total:value/100,fingerprint}};
}
export function compareBudgetOptions<T extends OptionLine>(options:readonly OptionDraft<T>[],scope:string){
 if(options.length<2||options.length>3||new Set(options.map(o=>o.tier)).size!==options.length)return "Monte pelo menos duas opções distintas.";
 const checked=optionTiers.flatMap(t=>options.filter(o=>o.tier===t.id));
 if(checked.length!==options.length||checked.some(o=>{const result=captureBudgetOption({...o,confirmedFingerprint:o.fingerprint});return o.scope!==scope||!result.ok||result.option.total!==o.total||result.option.subtotal!==o.subtotal;}))return "As opções mudaram ou pertencem a condições diferentes. Confira novamente.";
 for(let i=1;i<checked.length;i++)if(checked[i].total<=checked[i-1].total)return "Organize os totais em ordem crescente: Bom, Melhor, Ótimo.";
 return null;
}
export function reviewBudgetOptionMargin<T extends OptionLine>(option:OptionDraft<T>,catalog:(CatalogMarginInput&{id:string})[]){
 const lines=option.items.map(line=>({id:line.productId,quantity:line.quantity,unitPrice:line.unitValue,discountPercent:line.discountPercent}));
 const warnings=quoteMarginWarnings(lines,catalog,option.discount,option.surcharge);
 const risk=budgetApprovalRequirement({purchaseItems:option.items,discount:option.discount,surcharge:option.surcharge,value:option.total},catalog);
 return {state:risk.required?"manager-review":warnings.unknown?"unknown-cost":"estimated" as const,reason:risk.reason,unknownCount:warnings.unknown};
}

type Row=Record<string,unknown>;
export type StoredBudgetOptions<T extends OptionLine=OptionLine>={version:1;scope:string;options:OptionDraft<T>[]};
/** Scope uses persisted identity and terms, not browser/session/temporary state. Tenant access is enforced by the ERP state route. */
export function budgetOptionScope(record:Row){
 const required=[record.customerId,record.paymentMethod,record.budgetPriceTable,record.endDate];
 if(required.some(value=>typeof value!=="string"||!value.trim())||typeof record.endDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(record.endDate)||!Number.isFinite(Date.parse(record.endDate+"T00:00:00Z"))||new Date(record.endDate+"T00:00:00Z").toISOString().slice(0,10)!==record.endDate)return "";
 return JSON.stringify([record.customerId,record.structureId||"",record.paymentMethod,record.budgetPriceTable,record.endDate]);
}
export const hasPendingBudgetOptions=(record:{quoteOptionsDraft?:unknown})=>record.quoteOptionsDraft!==undefined&&record.quoteOptionsDraft!==null;
function safeLine(raw:unknown):OptionLine{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Item de opção inválido.");
 const row=raw as Row;
 const str=(value:unknown,max:number,required=false)=>{
  if(value===undefined&&!required)return undefined;
  if(typeof value!=="string"||value.length>max||required&&!value.trim()||/[\u0000-\u001f\u007f]/.test(value))throw Error("Texto de item inválido.");
  return value;
 };
 const kind=str(row.kind,30);
 if(kind!==undefined&&!["Produto","Serviço","Custo adicional"].includes(kind))throw Error("Tipo de item inválido.");
 const result={id:str(row.id,150,true)!,description:str(row.description,300,true)!,productId:str(row.productId,150),quantity:row.quantity as number,unitValue:row.unitValue as number,discountPercent:row.discountPercent as number|undefined,kind,unitOfMeasure:str(row.unitOfMeasure,25)};
 return result;
}
export function normalizeStoredBudgetOptions(raw:unknown,record:Row):StoredBudgetOptions|null{
 if(raw===undefined||raw===null)return null;
 if(!raw||typeof raw!=="object"||Array.isArray(raw)||JSON.stringify(raw).length>160000)throw Error("Comparação de orçamento inválida.");
 const draft=raw as Row,scope=budgetOptionScope(record);
 if(!scope||draft.version!==1||draft.scope!==scope||!Array.isArray(draft.options)||draft.options.length<1||draft.options.length>3)throw Error("As alternativas pertencem a outro cliente, unidade, condições ou versão.");
 const options:OptionDraft[]=[];
 for(const rawOption of draft.options){
  if(!rawOption||typeof rawOption!=="object"||Array.isArray(rawOption))throw Error("Alternativa inválida.");
  const row=rawOption as Row;
  if(row.scope!==scope||!Array.isArray(row.items)||row.items.length<1||row.items.length>200||typeof row.description!=="string"||typeof row.fingerprint!=="string"||options.some(option=>option.tier===row.tier))throw Error("Alternativa inválida ou repetida.");
  const result=captureBudgetOption({tier:row.tier as OptionTier,scope,description:row.description,items:row.items.map(safeLine),discount:row.discount as number,surcharge:row.surcharge as number,confirmedFingerprint:row.fingerprint});
  if(!result.ok||result.option.total!==row.total||result.option.subtotal!==row.subtotal)throw Error("Preço ou composição da alternativa mudou. Confira novamente.");
  options.push(result.option);
 }
 return {version:1,scope,options};
}
/** Explicitly remove comparison in an ordinary draft save before finalizing single-price quote. Never implicitly strip or convert it. */
export function validateBudgetOptionsTransition(before:Row|undefined,next:Row){
 const had=Boolean(before&&hasPendingBudgetOptions(before)),has=hasPendingBudgetOptions(next);
 if((had||has)&&next.status!=="Em elaboração")throw Error("Salve as alternativas como rascunho. Para finalizar uma proposta única, descarte a comparação e salve o rascunho antes.");
 if(had&&!has&&next.quoteOptionsDraft!==null)throw Error("A comparação existente não pode desaparecer sem descarte explícito.");
 if(has&&(next.clientApproval||before?.clientApproval||before&&before.status!=="Em elaboração"))throw Error("Crie uma nova proposta em rascunho para comparar alternativas; preserve o orçamento anterior e seu aceite.");
 if(has)next.quoteOptionsDraft=normalizeStoredBudgetOptions(next.quoteOptionsDraft,next);
}
