import type {ActionState} from "./chatdesk-actions.ts";
import {resolvePdvUnitPrice} from "./pdv-price-tables.ts";
const normalize=(value:unknown)=>String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").trim();
export function chatdeskCatalog(state:ActionState,query:string,quantity:number,allowed:readonly string[]){
 if(!Number.isFinite(quantity)||quantity<=0||quantity>10000||Math.abs(quantity*1000-Math.round(quantity*1000))>1e-6)throw Error("Informe uma quantidade válida (até três casas decimais).");
 const term=normalize(query).slice(0,100);
 if(term.length<2)return [];
 return ["Produtos","Serviços"].filter(module=>allowed.includes(module)).flatMap(module=>(state.moduleRecords[module]||[]).filter(row=>{
  const status=normalize(row.status);
  return row.id&&row.name&&!/inativ|bloquead|arquivad|cancelad|excluid/.test(status)&&[row.name,row.id,row.sku,row.barcode,row.category,row.brand,row.model].some(value=>normalize(value).includes(term));
 }).map(row=>{
  const kind=module==="Produtos"?"Produto":"Serviço";
  const pricing=resolvePdvUnitPrice({...row,kind},quantity,"Padrão");
  const unitPrice=Number.isFinite(pricing.unitPrice)&&pricing.unitPrice>0?pricing.unitPrice:null;
  const stock=kind==="Produto"&&typeof row.stockCurrent==="number"&&Number.isFinite(row.stockCurrent)?row.stockCurrent:null;
  return {id:String(row.id),name:String(row.name),kind,unit:String(row.unitOfMeasure||(kind==="Produto"?"un":"serviço")),unitPrice,stock,quantity,priceRule:pricing.priceRule,total:unitPrice===null?null:Math.round(unitPrice*quantity*100)/100};
 })).slice(0,30);
}
