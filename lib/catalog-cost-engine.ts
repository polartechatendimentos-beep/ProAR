/** Pure, auditable pricing calculation for catalog products and services. AI may explain results but never supply missing costs silently. */
export type CostLine = { id:string; label:string; quantity:number; unitCost:number; category:"material"|"labor"|"travel"|"overhead"|"other" };
export type PriceScenario = { taxPercent:number; marginPercent:number; cardFeePercent?:number; expensePercent?:number; discountPercent?:number };
export type PriceResult = { cost:number; suggestedPrice:number|null; netRevenue:number|null; estimatedProfit:number|null; effectiveMarginPercent:number|null; warnings:string[]; breakdown:Record<string,number> };
const money=(value:number)=>{if(!Number.isFinite(value)||Math.abs(value)>1e12)throw new Error("Valor fora do limite de cálculo");return Math.round((value+Number.EPSILON)*100)/100;};
const priceUp=(value:number)=>{money(value);return Math.ceil(value*100-1e-8)/100;};
export function calculateCatalogPrice(lines:CostLine[], scenario:PriceScenario):PriceResult {
  if(!Array.isArray(lines)||lines.length>500)throw new Error("Composição inválida ou extensa demais");
  for(const key of ['taxPercent','marginPercent'] as const)if(!Number.isFinite(scenario[key]))throw new Error("Informe impostos e margem");
  const warnings:string[]=[];
  const breakdown:Record<string,number>={material:0,labor:0,travel:0,overhead:0,other:0};
  const ids=new Set<string>();
  for(const line of lines){
    if(!line||typeof line.id!=="string"||!line.id||line.id.length>100||ids.has(line.id)||typeof line.label!=="string"||line.label.length>500)throw new Error("Identificação de custo inválida");ids.add(line.id);
    if(!line||!Number.isFinite(line.quantity)||!Number.isFinite(line.unitCost)||line.quantity<0||line.unitCost<0)throw new Error("Custo ou quantidade inválidos");
    if(!Object.hasOwn(breakdown,line.category))throw new Error("Categoria de custo inválida");
    breakdown[line.category]+=line.quantity*line.unitCost;
  }
  for(const [key,value] of Object.entries(scenario))if(value!==undefined&&(!Number.isFinite(value)||value<0||value>=100))throw new Error(`Percentual inválido: ${key}`);
  const cost=money(Object.values(breakdown).reduce((a,b)=>a+b,0));
  if(!lines.length)warnings.push("Cadastre os custos antes de calcular o preço.");
  if(!breakdown.labor)warnings.push("Mão de obra não informada.");
  if(!breakdown.overhead)warnings.push("Despesas indiretas não informadas.");
  const taxes=scenario.taxPercent/100,margin=scenario.marginPercent/100,fee=(scenario.cardFeePercent||0)/100,expense=(scenario.expensePercent||0)/100,discount=(scenario.discountPercent||0)/100;
  const denominator=(1-discount)*(1-taxes-fee-expense-margin);
  if(denominator<=1e-12){warnings.push("A soma de impostos, taxas, despesas variáveis e margem inviabiliza o preço.");return{cost,suggestedPrice:null,netRevenue:null,estimatedProfit:null,effectiveMarginPercent:null,warnings,breakdown};}
  const suggestedPrice=priceUp(cost/denominator);
  const collected=money(suggestedPrice*(1-discount));
  const netRevenue=money(collected*(1-taxes-fee-expense));
  const estimatedProfit=money(netRevenue-cost);
  return{cost,suggestedPrice,netRevenue,estimatedProfit,effectiveMarginPercent:collected>0?money(100*estimatedProfit/collected):null,warnings,breakdown:Object.fromEntries(Object.entries(breakdown).map(([k,v])=>[k,money(v)]))};
}
export function explainCatalogPrice(result:PriceResult):string {
  if(result.suggestedPrice===null)return "Não foi possível formar preço: "+result.warnings.join(" ");
  return `Custo total R$ ${result.cost.toFixed(2)}; preço sugerido R$ ${result.suggestedPrice.toFixed(2)}; lucro estimado R$ ${result.estimatedProfit?.toFixed(2)}. ${result.warnings.join(" ")}`;
}

/** Markup is a factor of cost, not a percentage margin on sales revenue. The two must not be confused. */
export function catalogMarkupDetails(result:PriceResult,scenario:PriceScenario,currentPrice?:number) {
 const variable=(scenario.taxPercent+(scenario.cardFeePercent||0)+(scenario.expensePercent||0))/100;
 const margin=scenario.marginPercent/100,discount=(scenario.discountPercent||0)/100;
 const divisor=(1-discount)*(1-variable-margin),breakEven=(1-discount)*(1-variable);
 const usable=Number.isFinite(currentPrice)&&Number(currentPrice)>0?Number(currentPrice):null;
 const collected=usable===null?null:usable*(1-discount);
 const marketProfit=collected===null?null:money(collected*(1-variable)-result.cost);
 return {divisor:divisor>1e-12?divisor:null,factor:divisor>1e-12?1/divisor:null,
   markupPercent:result.suggestedPrice!==null&&result.cost>0?money((result.suggestedPrice/result.cost-1)*100):null,
   minimumPrice:result.cost>0&&breakEven>1e-12?priceUp(result.cost/breakEven):null,
   currentProfit:marketProfit,currentMarginPercent:collected&&marketProfit!==null?money(marketProfit/collected*100):null,
   maximumCost:usable!==null&&divisor>1e-12?Math.floor(usable*divisor*100+1e-8)/100:null};
}
