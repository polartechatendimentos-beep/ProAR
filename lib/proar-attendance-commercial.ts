import type {ActionState} from "./chatdesk-actions.ts";
import {BUDGET_PRICE_TABLES,resolveBudgetUnitPrice,type BudgetPriceTable,type ProductTablePrices} from "./pdv-price-tables.ts";
const norm=(v:unknown)=>String(v??"").normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim().replace(/(?<=\d)[.](?=\d{3}\b)/g,"").replace(/\s+/g," ");
const words=(v:unknown)=>norm(v).match(/[a-z0-9]+/g)||[];
export type ContextCatalogRow={id:string;name:string;kind:"Produto"|"Serviço";unit:string;priceRule:string;unitPrice:number|null;stock:number|null;quantity:number;total:number|null};
export type CommercialSeed={relevant:boolean;query:string;quantity:string};
export function commercialSeed(text:string):CommercialSeed{
 const q=norm(text);
 const capacityQuestion=/\b(?:quantos?\s+btus?|qual\s+(?:a\s+)?capacidade|dimensionamento|qual\s+ar\s+condicionado\s+(?:ideal|para))\b/.test(q);
 if(!capacityQuestion&&!/\b(?:preco|valor|quanto|orcamento|cotacao|comprar|venda|vende|tem|disponivel|estoque|material|insumo)\b/.test(q))return {relevant:false,query:"",quantity:"1"};
 // A sizing question opens the estimation tool instead of preselecting a product before the room data is confirmed.
 if(capacityQuestion&&!/\b(?:preco|valor|orcamento|cotacao|comprar|estoque)\b/.test(q))return {relevant:true,query:"",quantity:"1"};
 const services=[["desinstalacao",/\b(desinstalacao|retirada|remocao|desinstalar)\b/],["higienizacao",/\b(higienizacao|higienizar|limpeza)\b/],["instalacao",/\b(instalacao|instalar)\b/],["manutencao",/\b(manutencao|conserto|reparo)\b/],["pmoc",/\bpmoc\b/],["cobre",/\bcobre\b/],["isolamento",/\bisolamento\b/],["capacitor",/\bcapacitor\b/],["ar condicionado",/\bar condicionado\b/]];
 const matches=services.filter(([,regex])=>(regex as RegExp).test(q));
 // "instalação" in "desinstalação" is not treated as the same service.
 const exact=matches.length===1?String(matches[0][0]):matches.length>1&&matches.filter(m=>m[0]!=="ar condicionado").length===1?String(matches.find(m=>m[0]!=="ar condicionado")?.[0]||""):"";
 const capacity=q.match(/\b(9000|12000|18000|22000|24000|30000|36000|48000|60000)\s*(?:btus?|btu\/h)\b/)?.[1];
 const explicit=q.match(/\b(\d{1,4}(?:[,.]\d{1,3})?)\s*[x×]\s*[a-z]/)?.[1];
 return {relevant:true,query:[exact,exact&&capacity?capacity:""].filter(Boolean).join(" "),quantity:explicit?.replace(",",".")||"1"};
}
export function contextualCatalog(state:ActionState,query:string,quantity:number,table:BudgetPriceTable,allowed:readonly string[],canStock:boolean):ContextCatalogRow[]{
 if(!BUDGET_PRICE_TABLES.includes(table)||!Number.isFinite(quantity)||quantity<=0||quantity>10000||Math.abs(quantity*1000-Math.round(quantity*1000))>1e-6)throw Error("Informe tabela e quantidade válidas.");
 const term=norm(query),tokens=words(term);if(term.length<2||term.length>100||!tokens.length)return [];
 const candidates=["Produtos","Serviços"].filter(name=>allowed.includes(name)).flatMap(name=>(state.moduleRecords[name]??[]).map(row=>({row,kind:name==="Produtos"?"Produto" as const:"Serviço" as const})));
 const idCount=new Map<string,number>();for(const {row} of candidates){const id=String(row.id??"");if(id)idCount.set(id,(idCount.get(id)||0)+1);}
 return candidates.filter(({row})=>row.id&&row.name&&idCount.get(String(row.id))===1&&!/inativ|bloquead|arquivad|cancelad|excluid/.test(norm(row.status))).flatMap(({row,kind})=>{
  const exact=[row.id,row.sku,row.barcode,row.name].some(v=>norm(v)===term);
  const text=[row.name,row.id,row.sku,row.category,row.brand,row.model].flatMap(words);
  if(!exact&&!tokens.every(t=>text.includes(t)))return [];
  const price=resolveBudgetUnitPrice({value:typeof row.value==="number"?row.value:undefined,tablePrices:row.tablePrices as ProductTablePrices},table);
  const unitPrice=Number.isFinite(price.price)&&price.price>0?price.price:null;
  return [{id:String(row.id),name:String(row.name),kind,unit:String(row.unitOfMeasure||(kind==="Produto"?"un":"serviço")),unitPrice,stock:canStock&&kind==="Produto"&&typeof row.stockCurrent==="number"&&Number.isFinite(row.stockCurrent)?row.stockCurrent:null,quantity,priceRule:price.rule,total:unitPrice===null?null:Math.round(unitPrice*quantity*100)/100,exact}];
 }).sort((a,b)=>Number(b.exact)-Number(a.exact)||a.name.localeCompare(b.name,"pt-BR")).slice(0,15).map(({exact:_exact,...row})=>row);
}
const money=(v:number)=>v.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function commercialDraft(row:ContextCatalogRow,confirmed:boolean){
 if(!confirmed||row.unitPrice===null||row.total===null||row.stock!==null&&row.stock<row.quantity)return null;
 return "Prévia de cotação: "+row.name+" — "+row.quantity.toLocaleString("pt-BR")+" "+row.unit+" × "+money(row.unitPrice)+" = "+money(row.total)+". Valor sujeito à conferência das condições do atendimento, "+(row.kind==="Produto"?"estoque e entrega":"equipamento, local e materiais necessários")+". Nenhum serviço ou produto reservado.";
}
