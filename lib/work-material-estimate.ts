import {workCompositionErrors,type WorkStageComposition} from "./work-stage-composition.ts";
export type WorkMaterialEnvironment={id:string;name:string;copperMeters:number};
export const MATERIAL_KEYS=["copperQuarter","copperThreeEighth","insulationQuarter","insulationThreeEighth","pp","exhaust","finish","exhaustPipe"] as const;
export type MaterialKey=typeof MATERIAL_KEYS[number];
export const MATERIAL_LABELS:Record<MaterialKey,string>={copperQuarter:"Cobre 1/4",copperThreeEighth:"Cobre 3/8",insulationQuarter:"Isolamento 1/4",insulationThreeEighth:"Isolamento 3/8",pp:"Cabo PP",exhaust:"Exaustor / tubulação forçada",finish:"Acabamento externo",exhaustPipe:"Tubulação de exaustão"};
export type WorkMaterialCoverageEntry={reserved:number;incoming:number;reservationRef?:string;purchaseRef?:string;expectedDate?:string;catalogProductId?:string;purchaseId?:string;purchaseItemId?:string};
export type WorkMaterialCoverage=Partial<Record<MaterialKey,WorkMaterialCoverageEntry>>;
export type WorkMaterialPlanning={
 remainingFridgeHouses:number;remainingExhaustPipeHouses:number;remainingExhaustFinishHouses:number;lossPercent:number;copperKgPrice:number;copperQuarterKgPrice?:number;copperThreeEighthKgPrice?:number;copperQuarterKgPerMeter:number;copperThreeEighthKgPerMeter:number;insulationQuarterPriceMeter:number;insulationThreeEighthPriceMeter:number;ppPriceMeter:number;exhaustUnitPrice:number;exhaustFinishUnitPrice:number;exhaustPipePriceMeter:number;exhaustPipeMetersPerHouse:number;environments:WorkMaterialEnvironment[];customerSuppliedMaterials?:MaterialKey[];quantitiesConfirmed?:boolean;materialCoverage?:WorkMaterialCoverage;inventoryLocationId?:string;stageCompositions?:WorkStageComposition[];
};
export function emptyWorkMaterialPlanning():WorkMaterialPlanning{return {remainingFridgeHouses:0,remainingExhaustPipeHouses:0,remainingExhaustFinishHouses:0,lossPercent:0,copperKgPrice:0,copperQuarterKgPerMeter:0,copperThreeEighthKgPerMeter:0,insulationQuarterPriceMeter:0,insulationThreeEighthPriceMeter:0,ppPriceMeter:0,exhaustUnitPrice:0,exhaustFinishUnitPrice:0,exhaustPipePriceMeter:0,exhaustPipeMetersPerHouse:0,environments:[],customerSuppliedMaterials:[],quantitiesConfirmed:false};}
const positive=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n)&&n>0&&n<=1e8;
const nonnegative=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n)&&n>=0&&n<=1e8;
const v=(n:unknown)=>nonnegative(n)?n:0;
const money=(n:number)=>Math.round(n*100)/100;
const validReference=(value:unknown)=>value===undefined||(typeof value==="string"&&value.length<=100&&!/[\x00-\x1f\x7f]/.test(value));
const validExpectedDate=(value:unknown)=>{if(value===undefined||value==="")return true;if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const d=new Date(value+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;};
export function estimateWorkMaterials(p:WorkMaterialPlanning,totalHouses:number){
 const issues:string[]=[],errors:string[]=[...workCompositionErrors(p.stageCompositions)];
 for(const key of ["remainingFridgeHouses","remainingExhaustPipeHouses","remainingExhaustFinishHouses"] as const){if(!Number.isInteger(p[key])||p[key]<0||!Number.isInteger(totalHouses)||p[key]>totalHouses)errors.push("Quantidade pendente deve ser inteira e não ultrapassar as casas da obra.");}
 if(!nonnegative(p.lossPercent)||p.lossPercent>100)errors.push("Perdas devem ficar entre 0 e 100%.");
 for(const key of ["copperKgPrice","copperQuarterKgPerMeter","copperThreeEighthKgPerMeter","insulationQuarterPriceMeter","insulationThreeEighthPriceMeter","ppPriceMeter","exhaustUnitPrice","exhaustFinishUnitPrice","exhaustPipePriceMeter","exhaustPipeMetersPerHouse"] as const)if(!nonnegative(p[key]))errors.push("Preço ou conversão inválida: "+key);
 for(const key of ["copperQuarterKgPrice","copperThreeEighthKgPrice"] as const)if(p[key]!==undefined&&!nonnegative(p[key]))errors.push("Preço de cobre inválido.");
 const rawEnvironments=Array.isArray(p.environments)?p.environments:[];
 const environments=rawEnvironments.filter(r=>r&&typeof r==="object");
 if(!Array.isArray(p.environments)||rawEnvironments.length!==environments.length||environments.length>100||new Set(environments.map(r=>r.id)).size!==environments.length||environments.some(r=>!r.id||!r.name?.trim()||!nonnegative(r.copperMeters)))errors.push("Revise a composição dos ambientes.");
 if(!validReference(p.inventoryLocationId)||(p.inventoryLocationId!==undefined&&p.inventoryLocationId!==""&&!p.inventoryLocationId.trim()))errors.push("Revise a localização de estoque vinculada à obra.");
 const coverage=p.materialCoverage;
 if(coverage!==undefined){
  if(!coverage||typeof coverage!=="object"||Array.isArray(coverage))errors.push("Cobertura de materiais inválida.");
  else for(const [key,entry] of Object.entries(coverage)){
   if(!MATERIAL_KEYS.includes(key as MaterialKey)||!entry||typeof entry!=="object"||Array.isArray(entry)||!nonnegative(entry.reserved)||!nonnegative(entry.incoming)||(["exhaust","finish"].includes(key)&&(!Number.isInteger(entry.reserved)||!Number.isInteger(entry.incoming))))errors.push("Revise estoque reservado e material a receber.");
   else if(!validReference(entry.reservationRef)||!validReference(entry.purchaseRef)||!validExpectedDate(entry.expectedDate))errors.push("Revise as referências e a data prevista do material.");
   else if(!validReference(entry.catalogProductId)||!validReference(entry.purchaseId)||!validReference(entry.purchaseItemId)||Boolean(entry.purchaseId)!==Boolean(entry.purchaseItemId)||Boolean(entry.purchaseId)&&!entry.catalogProductId?.trim())errors.push("Revise o vínculo ao produto e item de compra.");
  }
 }
 const customerSupplied=Array.isArray(p.customerSuppliedMaterials)?p.customerSuppliedMaterials:[];
 if(customerSupplied.some(key=>!MATERIAL_KEYS.includes(key)))errors.push("Material fornecido pelo cliente inválido.");
 if(v(p.remainingFridgeHouses)>0&&(!environments.length||environments.some(r=>!positive(r.copperMeters))))issues.push("Informe a metragem positiva de cada ambiente da rede frigorígena.");
 if(v(p.remainingFridgeHouses)>0&&(!positive(p.copperQuarterKgPerMeter)||!positive(p.copperThreeEighthKgPerMeter)))issues.push("Informe os fatores kg/m do cobre.");
 if(v(p.remainingExhaustPipeHouses)>0&&!positive(p.exhaustPipeMetersPerHouse))issues.push("Informe os metros por casa da tubulação de exaustão.");
 const baseMeters=environments.reduce((s,r)=>s+v(r.copperMeters),0),ppMeters=environments.reduce((s,r)=>s+v(r.copperMeters)+1,0);
 const loss=1+v(p.lossPercent)/100,fridge=v(p.remainingFridgeHouses),copperMeters=baseMeters*fridge*loss,ppTotal=ppMeters*fridge*loss;
 const qKg=copperMeters*v(p.copperQuarterKgPerMeter),eKg=copperMeters*v(p.copperThreeEighthKgPerMeter),exhaustUnits=v(p.remainingExhaustFinishHouses),pipeMeters=v(p.exhaustPipeMetersPerHouse)*v(p.remainingExhaustPipeHouses)*loss;
 const items:[MaterialKey,number,number,string][]=[
 ["copperQuarter",qKg,p.copperQuarterKgPrice??p.copperKgPrice,"kg"],["copperThreeEighth",eKg,p.copperThreeEighthKgPrice??p.copperKgPrice,"kg"],
 ["insulationQuarter",copperMeters,p.insulationQuarterPriceMeter,"m"],["insulationThreeEighth",copperMeters,p.insulationThreeEighthPriceMeter,"m"],["pp",ppTotal,p.ppPriceMeter,"m"],
 ["exhaust",exhaustUnits,p.exhaustUnitPrice,"un."],["finish",exhaustUnits,p.exhaustFinishUnitPrice,"un."],["exhaustPipe",pipeMeters,p.exhaustPipePriceMeter,"m"]];
 const rows=items.map(([key,quantity,unitPrice,unit])=>{const supplied=customerSupplied.includes(key),missing=quantity>0&&!supplied&&!positive(unitPrice);if(missing)issues.push(MATERIAL_LABELS[key]+": informe preço ou confirme fornecimento pelo cliente.");const cost=missing?null:money(quantity*(supplied?0:v(unitPrice)));return {key,label:MATERIAL_LABELS[key],quantity,unit,unitPrice:supplied?0:positive(unitPrice)?unitPrice:null,cost,supplied};});
 const knownTotal=money(rows.reduce((s,row)=>s+(row.cost??0),0));
 if(!Number.isFinite(knownTotal)||knownTotal>1e10)errors.push("Composição excede limite de cálculo.");
 const complete=errors.length===0&&issues.length===0&&p.quantitiesConfirmed===true;
 return {baseMeters,ppMeters,copperMeters,ppTotal,qKg,eKg,exhaustUnits,pipeMeters,rows,knownTotal,complete,total:complete?knownTotal:null,issues:[...new Set(issues)],errors:[...new Set(errors)]};
}
const unitKey=(u:unknown)=>String(u||"").trim().toLocaleLowerCase("pt-BR").replace(/\./g,"");
export function compatibleMaterialUnit(unitOfMeasure:unknown,key:MaterialKey){
 const unit=unitKey(unitOfMeasure);
 const accepted=key==="copperQuarter"||key==="copperThreeEighth"?["kg","quilograma","quilo"]:key==="exhaust"||key==="finish"?["un","und","unidade"]:["m","mt","metro","metros"];
 return accepted.includes(unit);
}
export function compatibleMaterialCost(product:{cost?:unknown;unitOfMeasure?:unknown;status?:unknown},key:MaterialKey){
 if(!positive(product.cost)||/inativ|cancelad/i.test(String(product.status||"")))return null;
 return compatibleMaterialUnit(product.unitOfMeasure,key)?product.cost:null;
}
export function completionCostEstimate(materials:number|null,labor:number|null,travel:number|null,other:number|null){
 if(![materials,labor,travel,other].every(nonnegative))return null;
 return money((materials??0)+(labor??0)+(travel??0)+(other??0));
}

/** Simulação consultiva; não movimenta estoque ou cria pedidos de compra. */
export function estimateWorkPurchases(plan:WorkMaterialPlanning,estimate:ReturnType<typeof estimateWorkMaterials>){
 const rows=estimate.rows.map(row=>{
  const entry=plan.materialCoverage?.[row.key];
  const required=row.supplied?0:row.quantity;
  const reserved=Math.min(required,v(entry?.reserved));
  const incoming=Math.min(Math.max(0,required-reserved),v(entry?.incoming));
  const buy=Math.max(0,required-reserved-incoming);
  const purchaseCost=buy===0?0:row.unitPrice===null?null:money(buy*row.unitPrice);
  return {...row,required,reserved,incoming,buy,purchaseCost};
 });
 const knownTotal=money(rows.reduce((sum,row)=>sum+(row.purchaseCost??0),0));
 const complete=estimate.complete&&rows.every(row=>row.purchaseCost!==null);
 return {rows,knownTotal,complete,total:complete?knownTotal:null};
}

/** Reclassifica apenas a previsão da obra: material recebido e já reservado.
 * Não registra nota de entrada, pedido de compra ou movimentação de estoque. */
export function transferIncomingToReserved(plan:WorkMaterialPlanning,key:MaterialKey,quantity:number):WorkMaterialPlanning|null{
 if(!MATERIAL_KEYS.includes(key)||plan.customerSuppliedMaterials?.includes(key)||!positive(quantity))return null;
 const entry=plan.materialCoverage?.[key];
 if(!entry||!nonnegative(entry.reserved)||!nonnegative(entry.incoming)||quantity>entry.incoming)return null;
 if((key==="exhaust"||key==="finish")&&(!Number.isInteger(quantity)||!Number.isInteger(entry.reserved)||!Number.isInteger(entry.incoming)))return null;
 const reserved=Number((entry.reserved+quantity).toFixed(9)),incoming=Number((entry.incoming-quantity).toFixed(9));
 if(!nonnegative(reserved)||!nonnegative(incoming)||reserved<=entry.reserved||incoming>=entry.incoming)return null;
 return {...plan,materialCoverage:{...plan.materialCoverage,[key]:{...entry,reserved,incoming}}};
}

export type WorkPurchaseFlag="overdue"|"today"|"upcoming"|"buy"|"missingDate"|"missingReference"|"missingPrice";
/** Civil day, independent of server/device locale or UTC midnight. */
export function workPlanningBusinessDate(now:Date=new Date()):string{
 const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
 const part=(type:string)=>parts.find(p=>p.type===type)?.value??"";
 return `${part("year")}-${part("month")}-${part("day")}`;
}
const purchasePriority:Record<WorkPurchaseFlag,number>={overdue:0,today:1,buy:2,upcoming:3,missingDate:4,missingReference:5,missingPrice:6};
/** Advisory only. Dates and references are operator-entered, not provider-verified. */
export function workPurchasePriorities(plan:WorkMaterialPlanning,estimate:ReturnType<typeof estimateWorkMaterials>,today:string){
 const usable=!estimate.errors.length&&!!today&&validExpectedDate(today);
 const provisional=!estimate.complete;
 const rows=usable?estimateWorkPurchases(plan,estimate).rows.map(row=>{
  const flags:WorkPurchaseFlag[]=[];
  const entry=plan.materialCoverage?.[row.key],date=entry?.expectedDate||"";
  const needIncoming=row.incoming>1e-8,needBuy=row.buy>1e-8;
  if(needBuy){flags.push("buy");if(row.purchaseCost===null)flags.push("missingPrice");}
  let days:number|null=null;
  if(needIncoming){
   if(date&&validExpectedDate(date)){
    days=(Date.parse(date+"T00:00:00Z")-Date.parse(today+"T00:00:00Z"))/86400000;
    if(days<0)flags.push("overdue");
    else if(days===0)flags.push("today");
    else if(days<=3)flags.push("upcoming");
   }else flags.push("missingDate");
   if(!entry?.purchaseRef?.trim())flags.push("missingReference");
  }
  flags.sort((a,b)=>purchasePriority[a]-purchasePriority[b]);
  return {...row,flags,expectedDate:date,days,priority:flags.length?purchasePriority[flags[0]]:99};
 }):[];
 rows.sort((a,b)=>a.priority-b.priority||(a.days??999999)-(b.days??999999));
 const count=(flag:WorkPurchaseFlag)=>rows.filter(row=>row.flags.includes(flag)).length;
 return {usable,provisional,rows,attention:rows.filter(row=>row.flags.length>0).length,overdue:count("overdue"),dueToday:count("today"),upcoming:count("upcoming"),buy:count("buy"),review:rows.filter(row=>row.flags.some(flag=>flag==="missingDate"||flag==="missingReference"||flag==="missingPrice")).length};
}
