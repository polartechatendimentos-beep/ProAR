import {hourlyWorkforceCost,type Workforce} from "./catalog-advanced-simulators.ts";
import {auditCatalogMargin,type CatalogMarginInput} from "./catalog-margin-audit.ts";
import type {CostLine} from "./catalog-cost-engine.ts";
import type {TechnicalSheetLine} from "./catalog-quantity-pricing.ts";
type Product={id:string;name:string;cost?:number;kind?:string;status?:string};
export function technicalSheetCost(sheet:TechnicalSheetLine[],products:Product[],currentId?:string){
 const quantities=new Map<string,number>(),issues:string[]=[];
 for(const row of sheet){
  if(!row.productId||row.productId===currentId||!Number.isFinite(row.quantityPerUnit)||row.quantityPerUnit<=0){issues.push("Material inválido ou referência ao próprio cadastro.");continue;}
  quantities.set(row.productId,(quantities.get(row.productId)||0)+row.quantityPerUnit);
 }
 const lines:CostLine[]=[];
 for(const [id,quantity] of quantities){
  const matches=products.filter(p=>p.id===id&&p.kind==="Produto");const product=matches.length===1?matches[0]:undefined;
  if(!product||/^inativ/i.test(product.status||"")||!Number.isFinite(product.cost)||!product.cost||product.cost<=0){issues.push((product?.name||id)+": custo válido não cadastrado.");continue;}
  lines.push({id:"sheet:"+id,label:product.name,quantity:Math.round(quantity*1000)/1000,unitCost:product.cost,category:"material"});
 }
 return {lines,issues,complete:sheet.length>0&&issues.length===0};
}
export function workforceCostLine(workforce:Workforce,serviceHours:number):CostLine{
 if(!Number.isFinite(serviceHours)||serviceHours<=0)throw Error("Informe as horas do serviço.");
 const hourly=hourlyWorkforceCost(workforce);if(hourly<=0)throw Error("Informe os custos da equipe.");
 return {id:"generated:workforce",label:"Equipe técnica por hora",quantity:serviceHours,unitCost:hourly,category:"labor"};
}
export function travelCostLines(input:{kilometers:number;kmPerLiter:number;fuelPerLiter:number;vehiclePerKm:number;tolls:number}):CostLine[]{
 if(Object.values(input).some(v=>!Number.isFinite(v)||v<0)||input.kmPerLiter<=0||input.kilometers<=0||input.fuelPerLiter<=0)throw Error("Informe distância, consumo e combustível.");
 const lines:CostLine[]=[{id:"generated:travel:fuel",label:"Combustível do deslocamento",quantity:input.kilometers,unitCost:input.fuelPerLiter/input.kmPerLiter,category:"travel"}];
 if(input.vehiclePerKm>0)lines.push({id:"generated:travel:vehicle",label:"Desgaste / custo do veículo por km",quantity:input.kilometers,unitCost:input.vehiclePerKm,category:"travel"});
 if(input.tolls>0)lines.push({id:"generated:travel:tolls",label:"Pedágio",quantity:1,unitCost:input.tolls,category:"travel"});
 return lines;
}
export function replaceCostGroup(lines:CostLine[],next:CostLine[],prefix:string){const prior=lines.filter(line=>!line.id.startsWith(prefix));return [...prior,...next];}
export function quoteMarginWarnings(lines:{id?:string;quantity:number;unitPrice:number;discountPercent?:number}[],catalog:(CatalogMarginInput&{id:string})[],discount:number,surcharge=0){
 const gross=lines.reduce((sum,l)=>sum+Math.max(0,l.quantity)*Math.max(0,l.unitPrice)*(1-Math.min(100,Math.max(0,l.discountPercent||0))/100),0);
 const net=Math.max(0,gross-Math.max(0,discount)+Math.max(0,surcharge)),factor=gross>0?net/gross:0;
 let belowCost=0,belowTarget=0,unknown=0,configuredReview=0;
 for(const line of lines){
  if(line.quantity<=0)continue;
  const candidates=catalog.filter(item=>item.id===line.id);const row=candidates.length===1?candidates[0]:undefined;
  if(!row){unknown++;if(candidates.some(item=>typeof item.costMarginPercent==="number"&&Number.isFinite(item.costMarginPercent)&&item.costMarginPercent>0&&item.costMarginPercent<100))configuredReview++;continue;}
  const price=Math.floor(Math.max(0,line.unitPrice)*(1-Math.min(100,Math.max(0,line.discountPercent||0))/100)*factor*100+1e-8)/100;
  if(price===0&&typeof row.cost==="number"&&row.cost>0){belowCost++;continue;}
  const result=auditCatalogMargin({...row,value:price});
  if(result.state==="below-cost")belowCost++;else if(result.state==="below-target")belowTarget++;else if(result.state!=="healthy"){unknown++;if(typeof row.costMarginPercent==="number"&&Number.isFinite(row.costMarginPercent)&&row.costMarginPercent>0&&row.costMarginPercent<100)configuredReview++;}
 }
 return {belowCost,belowTarget,unknown,configuredReview};
}
