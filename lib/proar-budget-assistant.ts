import {BUDGET_PRICE_TABLES,resolveBudgetUnitPrice,type BudgetPriceTable,type ProductTablePrices} from "./pdv-price-tables.ts";
export type BudgetAssistantCustomer={id:string;name:string;legalName?:string;tradeName?:string;status?:string};
export type BudgetAssistantProduct={id:string;name:string;kind?:string;status?:string;value?:number;unitOfMeasure?:string;tablePrices?:ProductTablePrices;sku?:string};
export type BudgetAssistantSeed={requestId:string;customerId:string;table:BudgetPriceTable;items:{productId:string;quantity:number}[]};
const norm=(v:unknown)=>String(v??"").normalize("NFD").replace(/\p{Diacritic}/gu,"").trim().toLowerCase().replace(/\s+/g," ");
const active=(v:unknown)=>!["inativo","inativa","cancelado","cancelada","bloqueado","bloqueada"].includes(norm(v));
export function isBudgetPreparationRequest(value:string){return /^(?:por favor,?\s+)?(?:criar|crie|novo|abrir|abra|preparar|prepare|gerar|gere|montar|monte)\s+(?:um\s+)?orcamento(?:\s|:|$)/.test(norm(value));}
export function splitBudgetRequest(value:string){
 const parts=value.trim().split(/[\n;]+/).map(x=>x.trim()).filter(Boolean);
 const first=(parts.shift()||"").replace(/^(?:por favor,?\s+)?(?:criar|crie|novo|abrir|abra|preparar|prepare|gerar|gere|montar|monte)\s+(?:um\s+)?or[cç]amento\s*(?:para\s+|:\s*)?/i,"").replace(/^cliente\s*:\s*/i,"").trim();
 return {customer:first,lines:parts.join("\n")};
}
export function budgetAssistantDraft(customerText:string,lineText:string,table:BudgetPriceTable,customers:BudgetAssistantCustomer[],catalog:BudgetAssistantProduct[]){
 const issues:string[]=[];
 if(!BUDGET_PRICE_TABLES.includes(table))issues.push("Selecione uma tabela válida.");
 const customerKey=norm(customerText);
 const matching=customerKey?customers.filter(c=>active(c.status)&&[c.id,c.name,c.legalName,c.tradeName].some(v=>norm(v)===customerKey)):[];
 const customer=matching.length===1&&customers.filter(c=>c.id===matching[0].id).length===1?matching[0]:null;
 if(!customer)issues.push(matching.length>1?"Mais de um cliente encontrado. Informe o código exato.":"Informe o nome completo ou código de um cliente ativo.");
 const requests=lineText.split(/[\n;]+/).map(s=>s.trim()).filter(Boolean);
 if(!requests.length||requests.length>30)issues.push("Informe de 1 a 30 itens, no formato 2 x nome ou código.");
 const used=new Set<string>(),items:{productId:string;quantity:number;name:string;unitValue:number;priceRule:string;kind:"Produto"|"Serviço";unitOfMeasure:string}[]=[];
 for(const [index,line] of requests.slice(0,30).entries()){
  const parsed=/^(\d+(?:[,.]\d{1,3})?)\s*[x×]\s*(.{1,180})$/i.exec(line);
  const quantity=parsed?Number(parsed[1].replace(",",".")):NaN;
  if(!parsed||!Number.isFinite(quantity)||quantity<=0||quantity>10000){issues.push("Linha "+(index+1)+": informe quantidade válida e nome/código.");continue;}
  const term=norm(parsed[2]);
  const found=catalog.filter(p=>active(p.status)&&(p.kind==="Produto"||p.kind==="Serviço")&&[p.id,p.name,p.sku].some(v=>norm(v)===term));
  if(found.length!==1||catalog.filter(p=>p.id===found[0].id).length!==1){issues.push("Linha "+(index+1)+": item não identificado de forma única. Use o código exato do catálogo.");continue;}
  const item=found[0];if(used.has(item.id)){issues.push("Linha "+(index+1)+": item repetido. Some as quantidades na mesma linha.");continue;}used.add(item.id);
  const pricing=resolveBudgetUnitPrice(item,table);
  if(typeof pricing.price!=="number"||!Number.isFinite(pricing.price)||pricing.price<=0||pricing.price>10000000){issues.push("Linha "+(index+1)+": preço não confirmado no cadastro.");continue;}
  items.push({productId:item.id,quantity,name:item.name,unitValue:pricing.price,priceRule:pricing.rule,kind:item.kind as "Produto"|"Serviço",unitOfMeasure:item.unitOfMeasure||(item.kind==="Serviço"?"SV":"UN")});
 }
 const subtotal=items.reduce((sum,r)=>sum+r.quantity*r.unitValue,0);
 return {customer,items,subtotal,issues,ready:Boolean(customer&&items.length&&issues.length===0&&Number.isFinite(subtotal))};
}
/** Validate IDs again against the current permission-scoped catalogue on handoff. */
export function resolveBudgetAssistantSeed(seed:BudgetAssistantSeed,customers:BudgetAssistantCustomer[],catalog:BudgetAssistantProduct[]){
 if(!seed.requestId||!BUDGET_PRICE_TABLES.includes(seed.table)||!seed.items.length||seed.items.length>30)return null;
 const selected=customers.filter(c=>c.id===seed.customerId&&active(c.status));
 if(selected.length!==1||customers.filter(c=>c.id===seed.customerId).length!==1)return null;
 const lines=seed.items.map(r=>Number.isFinite(r.quantity)&&r.quantity>0&&r.quantity<=10000&&typeof r.productId==="string"?r.quantity+" x "+r.productId:"").join("\n");
 const result=budgetAssistantDraft(seed.customerId,lines,seed.table,customers,catalog);
 if(!result.ready||result.items.length!==seed.items.length||result.customer?.id!==seed.customerId||result.items.some((r,i)=>r.productId!==seed.items[i].productId||r.quantity!==seed.items[i].quantity))return null;
 return result;
}
