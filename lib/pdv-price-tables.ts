import { quantityPrice } from "./catalog-quantity-pricing.ts";

export const PDV_PRICE_TABLES = ["Padrão", "Varejo", "Atacado", "Construtora", "Cliente especial"] as const;
export type PdvPriceTable = typeof PDV_PRICE_TABLES[number];
export const PRODUCT_PRICE_TABLES = ["Varejo", "Atacado", "Construtora", "Cliente especial", "Empresas", "PMOC", "Obras", "Contrato", "Licitação", "Promocional"] as const;
export const BUDGET_PRICE_TABLES=["Padrão",...PRODUCT_PRICE_TABLES] as const;
export type BudgetPriceTable=typeof BUDGET_PRICE_TABLES[number];
export function normalizeBudgetPriceTable(value:unknown):BudgetPriceTable{return BUDGET_PRICE_TABLES.find(table=>table===value)??"Padrão";}
export type ProductPriceTable = typeof PRODUCT_PRICE_TABLES[number];
export type ProductTablePrices = Partial<Record<ProductPriceTable, number>>;

export function normalizePdvPriceTable(value: unknown): PdvPriceTable | null {
  if (value === undefined) return "Padrão";
  return PDV_PRICE_TABLES.find(table=>table===value)??null;
}

function validPrice(value: unknown): value is number {
  return typeof value==="number" && Number.isFinite(value) && value>0 && value<=10_000_000
    && Math.abs(value*100-Math.round(value*100))<1e-6;
}

export function validProductTablePrices(raw: unknown): boolean {
  return raw===undefined || (raw!==null && typeof raw==="object" && !Array.isArray(raw)
    && Object.entries(raw).every(([field,value])=>PRODUCT_PRICE_TABLES.some(table=>table===field)&&validPrice(value)));
}

export function resolvePdvUnitPrice(record: {kind?:unknown;value?:unknown;price?:number;basePrice?:number;tablePrices?:unknown;wholesalePrice?:unknown;wholesaleMinimumQuantity?:unknown}, quantity: number, table: PdvPriceTable) {
  const base=Number(record.value??record.basePrice??record.price??0);
  const minimum=Number(record.wholesaleMinimumQuantity);
  if (record.kind==="Produto"&&table!=="Padrão"&&validProductTablePrices(record.tablePrices)) {
    const selected=(record.tablePrices as ProductTablePrices|undefined)?.[table];
    if (selected!==undefined) return {unitPrice:selected,minimumQuantity:null,priceRule:`Tabela ${table}`};
  }
  const rules=table==="Padrão"||table==="Atacado"
    ? record.wholesalePrice!=null&&minimum>0?[{minimumQuantity:minimum,unitPrice:Number(record.wholesalePrice)}]:[] : [];
  const pricing=quantityPrice(base,quantity,rules);
  return {...pricing,priceRule:pricing.minimumQuantity?`Atacado a partir de ${pricing.minimumQuantity}`:"Padrão"};
}

export function resolveBudgetUnitPrice(record:{value?:number;tablePrices?:ProductTablePrices},table:BudgetPriceTable){
 const custom=table!=="Padrão"&&validProductTablePrices(record.tablePrices)?record.tablePrices?.[table]:undefined;
 return {price:custom??record.value??0,rule:custom===undefined?"Padrão":`Tabela ${table}`};
}
