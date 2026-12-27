import type {ActionState,ActionRow} from "./chatdesk-actions.ts";
import {BUDGET_PRICE_TABLES,resolveBudgetUnitPrice,validProductTablePrices,type BudgetPriceTable,type ProductTablePrices} from "./pdv-price-tables.ts";
export type QuoteSelection={id:string;quantity:number};
type QuoteLine={id:string;kind:"Produto"|"Serviço";name:string;unit:string;quantity:number;unitCents:number;totalCents:number;stockCheck:"registered"|"insufficient"|"unconfirmed"|"not_applicable";priceRule:string};
export type CommercialQuotePreview={table:BudgetPriceTable;lines:QuoteLine[];totalCents:number;reviewRequired:boolean;notice:string};
const norm=(v:unknown)=>String(v??"").normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim();
const clean=(v:unknown,max=140)=>typeof v==="string"&&v.trim()&&v.trim().length<=max&&!/[\u0000-\u001f\u007f]/.test(v)?v.trim():"";
const active=(r:ActionRow)=>/^ativ[oa]$/.test(norm(r.status));
export function validateQuoteSelection(raw:unknown):QuoteSelection[]{
 if(!Array.isArray(raw)||!raw.length||raw.length>30)throw Error("Selecione até 30 itens para a cotação.");
 const rows=raw.map(r=>{
  if(!r||typeof r!=="object"||Array.isArray(r)||typeof r.id!=="string"||!clean(r.id,100)||r.id!==r.id.trim()||typeof r.quantity!=="number"||!Number.isFinite(r.quantity)||r.quantity<=0||r.quantity>10000||Math.abs(Math.round(r.quantity*1000)-r.quantity*1000)>1e-6)throw Error("Item ou quantidade inválida.");
  return {id:r.id as string,quantity:r.quantity as number};
 });
 if(new Set(rows.map(r=>r.id)).size!==rows.length)throw Error("Há itens repetidos; ajuste a quantidade de um único item.");
 return rows;
}
/** Fresh, read-only quote preview. Exact catalog identifiers, explicit
 * selected table, cents arithmetic, registered stock rather than a promise
 * of free or reserved stock. Never use stock data without its permission. */
export function prepareCommercialQuote(state:ActionState,selection:unknown,table:BudgetPriceTable,allowed:readonly string[],canViewStock:boolean):CommercialQuotePreview{
 const items=validateQuoteSelection(selection);
 if(!BUDGET_PRICE_TABLES.includes(table))throw Error("Tabela comercial inválida.");
 const available=["Produtos","Serviços"].flatMap(module=>(state.moduleRecords[module]??[]).map(row=>({module,row})));
 const lines=items.map(item=>{
  const matches=available.filter(r=>r.row.id===item.id);
  if(matches.length!==1||!allowed.includes(matches[0].module)||!active(matches[0].row))throw Error("Um item não está ativo ou não pertence ao catálogo autorizado.");
  const {row,module}=matches[0],kind=module==="Produtos"?"Produto" as const:"Serviço" as const,name=clean(row.name);
  if(!name)throw Error("Item cadastrado sem descrição válida.");
  if(table!=="Padrão"&&!validProductTablePrices(row.tablePrices))throw Error("Tabela do item precisa de revisão.");
  const price=resolveBudgetUnitPrice({value:typeof row.value==="number"?row.value:undefined,tablePrices:row.tablePrices as ProductTablePrices},table);
  if(table!=="Padrão"&&price.rule!=="Tabela "+table)throw Error("Um item não possui preço na tabela selecionada. Não foi aplicada outra tabela.");
  const unitCents=Math.round(price.price*100),mills=Math.round(item.quantity*1000);
  if(!Number.isFinite(price.price)||price.price<=0||price.price>10_000_000||Math.abs(price.price*100-unitCents)>1e-6||!Number.isSafeInteger(unitCents*mills))throw Error("Preço cadastrado inválido ou quantidade acima do limite.");
  const totalCents=Math.round(unitCents*mills/1000),current=row.stockCurrent;
  const stockCheck=kind==="Serviço"?"not_applicable" as const:!canViewStock||typeof current!=="number"||!Number.isFinite(current)||current<0?"unconfirmed" as const:current<item.quantity?"insufficient" as const:"registered" as const;
  return {id:item.id,name,kind,unit:clean(row.unitOfMeasure,25)||(kind==="Produto"?"un":"serviço"),quantity:item.quantity,unitCents,totalCents,stockCheck,priceRule:price.rule};
 });
 const totalCents=lines.reduce((n,row)=>n+row.totalCents,0);
 if(!Number.isSafeInteger(totalCents)||totalCents>1_000_000_000_00)throw Error("Valor da cotação acima do limite.");
 return {table,lines,totalCents,reviewRequired:lines.some(r=>r.stockCheck==="insufficient"||r.stockCheck==="unconfirmed"),notice:"Prévia baseada no cadastro atual. Estoque cadastrado não comprova disponibilidade livre; nenhum item foi reservado."};
}
const money=(cents:number)=>(cents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function commercialQuoteDraft(preview:CommercialQuotePreview,confirmed:boolean){
 if(!confirmed||preview.reviewRequired)return null;
 return ["Prévia de orçamento:",...preview.lines.map(r=>r.name+" — "+r.quantity.toLocaleString("pt-BR")+" "+r.unit+" × "+money(r.unitCents)+" = "+money(r.totalCents)),"Total: "+money(preview.totalCents)+".",preview.notice,"Condições, materiais, entrega e agendamento sujeitos à conferência."].join("\n");
}
