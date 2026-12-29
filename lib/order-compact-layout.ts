/** Presentation helpers: no mutation, pricing override, or implicit customer linking. */
type SearchableCatalog = {name:string; id:string; sku?:string; category?:string; description?:string};
const fold=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").trim();
export function filterOrderCatalog<T extends SearchableCatalog>(items:readonly T[],query:string){
  const terms=fold(query).split(/\s+/).filter(Boolean);
  return items.filter(item=>{const text=fold([item.name,item.sku,item.category,item.description].filter(Boolean).join(" "));return terms.every(term=>text.includes(term));});
}
export function quickOrderPhone(query:string){
  const value=query.trim();
  if(!/^\+?[\d ()-]+$/.test(value))return "";
  let digits=value.replace(/\D/g,"");
  if(digits.length===12||digits.length===13){if(!digits.startsWith("55"))return "";digits=digits.slice(2);}
  return /^\d{10,11}$/.test(digits)?digits:"";
}
export function orderCatalogSubtotal(value:unknown,quantity:unknown){
  const price=Number(value),qty=Number(quantity);
  return (Number.isFinite(price)?price:0)*(Number.isFinite(qty)&&qty>0?qty:1);
}
