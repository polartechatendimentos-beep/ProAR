export type WorkMaterialEnvironment = { id:string; name:string; copperMeters:number };
export type WorkMaterialPlanning = {
  remainingFridgeHouses:number;
  remainingExhaustPipeHouses:number;
  remainingExhaustFinishHouses:number;
  lossPercent:number;
  copperKgPrice:number;
  copperQuarterKgPerMeter:number;
  copperThreeEighthKgPerMeter:number;
  insulationQuarterPriceMeter:number;
  insulationThreeEighthPriceMeter:number;
  ppPriceMeter:number;
  exhaustUnitPrice:number;
  exhaustFinishUnitPrice:number;
  exhaustPipePriceMeter:number;
  exhaustPipeMetersPerHouse:number;
  environments:WorkMaterialEnvironment[];
  materialCoverage?: WorkMaterialCoverage;
};

export const RESERVA_MATERIAL_PLANNING:WorkMaterialPlanning={
  remainingFridgeHouses:42,
  remainingExhaustPipeHouses:42,
  remainingExhaustFinishHouses:42,
  lossPercent:0,
  copperKgPrice:129,
  copperQuarterKgPerMeter:0.150,
  copperThreeEighthKgPerMeter:0.203,
  insulationQuarterPriceMeter:1.70,
  insulationThreeEighthPriceMeter:1.80,
  ppPriceMeter:7.50,
  exhaustUnitPrice:89,
  exhaustFinishUnitPrice:25,
  exhaustPipePriceMeter:7,
  exhaustPipeMetersPerHouse:8,
  environments:[
    {id:"sala",name:"Sala",copperMeters:2.5},
    {id:"quarto-frente",name:"Quarto frente",copperMeters:10},
    {id:"quarto-meio",name:"Quarto meio",copperMeters:2},
    {id:"quarto-fundo",name:"Quarto fundo",copperMeters:2},
    {id:"home",name:"Home",copperMeters:6},
  ],
};

export function calculateWorkMaterials(draft:WorkMaterialPlanning){
    const baseMeters=draft.environments.reduce((sum,item)=>sum+Math.max(0,Number(item.copperMeters)||0),0);
    const ppMeters=draft.environments.reduce((sum,item)=>sum+Math.max(0,Number(item.copperMeters)||0)+1,0);
    const loss=1+Math.max(0,draft.lossPercent||0)/100;
    const fridge=Math.max(0,draft.remainingFridgeHouses||0);
    const copperMeters=baseMeters*fridge*loss;
    const ppTotal=ppMeters*fridge*loss;
    const qKg=copperMeters*draft.copperQuarterKgPerMeter;
    const eKg=copperMeters*draft.copperThreeEighthKgPerMeter;
    const qCopper=qKg*draft.copperKgPrice;
    const eCopper=eKg*draft.copperKgPrice;
    const qIns=copperMeters*draft.insulationQuarterPriceMeter;
    const eIns=copperMeters*draft.insulationThreeEighthPriceMeter;
    const pp=ppTotal*draft.ppPriceMeter;
    const exhaustUnits=Math.max(0,draft.remainingExhaustFinishHouses||0);
    const exhaustPipeHouses=Math.max(0,draft.remainingExhaustPipeHouses||0);
    const exhaust=draft.exhaustUnitPrice*exhaustUnits;
    const finish=draft.exhaustFinishUnitPrice*exhaustUnits;
    const pipeMeters=draft.exhaustPipeMetersPerHouse*exhaustPipeHouses*loss;
    const pipe=pipeMeters*draft.exhaustPipePriceMeter;
    return {baseMeters,ppMeters,copperMeters,ppTotal,qKg,eKg,qCopper,eCopper,qIns,eIns,pp,exhaustUnits,exhaustPipeHouses,exhaust,finish,pipeMeters,pipe,total:qCopper+eCopper+qIns+eIns+pp+exhaust+finish+pipe};
}

export const workMaterialKeys=["copperQuarter","copperThreeEighth","insulationQuarter","insulationThreeEighth","pp","exhaust","finish","pipe"] as const;
export type WorkMaterialKey=(typeof workMaterialKeys)[number];
export type WorkMaterialCoverage=Partial<Record<WorkMaterialKey,{stock:number;incoming:number}>>;
const materialLabels={copperQuarter:"Cobre 1/4",copperThreeEighth:"Cobre 3/8",insulationQuarter:"Isolamento 1/4",insulationThreeEighth:"Isolamento 3/8",pp:"Cabo PP",exhaust:"Exaustor / tubulação forçada",finish:"Acabamento externo",pipe:"Tubulação de exaustão"} satisfies Record<WorkMaterialKey,string>;
const fields={
  remainingFridgeHouses:"Casas com frigorigénea pendente",remainingExhaustPipeHouses:"Casas com tubulação de exaustão pendente",
  remainingExhaustFinishHouses:"Casas com exaustor ou acabamento pendente",lossPercent:"Margem de perda (%)",
  copperKgPrice:"Cobre (R$/kg)",copperQuarterKgPerMeter:"Cobre 1/4 (kg/m)",copperThreeEighthKgPerMeter:"Cobre 3/8 (kg/m)",
  insulationQuarterPriceMeter:"Isolamento 1/4 (R$/m)",insulationThreeEighthPriceMeter:"Isolamento 3/8 (R$/m)",ppPriceMeter:"Cabo PP (R$/m)",
  exhaustUnitPrice:"Exaustor (R$/un.)",exhaustFinishUnitPrice:"Acabamento externo (R$/un.)",exhaustPipePriceMeter:"Tubulação de exaustão (R$/m)",exhaustPipeMetersPerHouse:"Tubulação de exaustão (m/casa)",
} as const;
type QtyField=keyof typeof fields;
const obj=(v:unknown): Record<string,unknown>|undefined=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:undefined;
const number=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=100_000_000;
const line=(v:number)=>Math.round(v*1000)/1000;
export function parseWorkMaterialPlan(value:unknown):WorkMaterialPlanning|null{
  const data=obj(value);
  if(!data||!Array.isArray(data.environments)||!data.environments.length||data.environments.length>200)return null;
  const numbers={} as Record<QtyField,number>;
  for(const k of Object.keys(fields) as QtyField[]){const n=data[k];if(!number(n))return null;numbers[k]=n;}
  const environments:WorkMaterialEnvironment[]=[];
  for(const row of data.environments){
    const r=obj(row);
    if(!r||typeof r.id!=="string"||!r.id||r.id.length>100||environments.some(x=>x.id===r.id)||typeof r.name!=="string"||r.name.length>150||!number(r.copperMeters))return null;
    environments.push({id:r.id,name:r.name,copperMeters:r.copperMeters});
  }
  const materialCoverage:WorkMaterialCoverage={};
  const coverage=obj(data.materialCoverage);
  for(const key of workMaterialKeys){
    if(!coverage||coverage[key]==null)continue;
    const r=obj(coverage[key]);
    if(!r||!number(r.stock)||!number(r.incoming))return null;
    if(r.stock||r.incoming)materialCoverage[key]={stock:r.stock,incoming:r.incoming};
  }
  return {...numbers,environments,materialCoverage};
}
export const sameMaterialPlan=(first:WorkMaterialPlanning,second:WorkMaterialPlanning)=>JSON.stringify(parseWorkMaterialPlan(first))===JSON.stringify(parseWorkMaterialPlan(second));

export function materialPurchases(plan:WorkMaterialPlanning){
  const c=calculateWorkMaterials(plan);
  const need=[c.qKg,c.eKg,c.copperMeters,c.copperMeters,c.ppTotal,c.exhaustUnits,c.exhaustUnits,c.pipeMeters];
  const prices=[plan.copperKgPrice,plan.copperKgPrice,plan.insulationQuarterPriceMeter,plan.insulationThreeEighthPriceMeter,plan.ppPriceMeter,plan.exhaustUnitPrice,plan.exhaustFinishUnitPrice,plan.exhaustPipePriceMeter];
  return workMaterialKeys.map((key,i)=>{
    const required=line(need[i]),coverage=plan.materialCoverage?.[key];
    const stock=line(Math.min(required,coverage?.stock??0));
    const incoming=line(Math.min(Math.max(0,required-stock),coverage?.incoming??0));
    const buy=line(Math.max(0,required-stock-incoming));
    return {key,label:materialLabels[key],unit:i<2?"kg": i===5||i===6?"un.":"m",required,stock,incoming,buy,estimated:Math.round(buy*prices[i]*100)/100};
  });
}

export type WorkMaterialHistory={at:string;author:string;changes:{label:string;before:string|number;after:string|number}[];beforeTotal:number;afterTotal:number};
export function materialPlanHistory(previous:WorkMaterialPlanning,next:WorkMaterialPlanning,author:string,at:string):WorkMaterialHistory{
  const changes:WorkMaterialHistory["changes"]=[];
  const add=(label:string,before:string|number,after:string|number)=>{if(before!==after)changes.push({label,before,after});};
  for(const key of Object.keys(fields) as QtyField[])add(fields[key],previous[key],next[key]);
  const ids=new Set([...previous.environments,...next.environments].map(r=>r.id));
  for(const id of ids){
    const a=previous.environments.find(x=>x.id===id),b=next.environments.find(x=>x.id===id);
    add("Ambiente",a?`${a.name||"Sem nome"}: ${a.copperMeters} m`:"Não existia",b?`${b.name||"Sem nome"}: ${b.copperMeters} m`:"Removido");
  }
  for(const key of workMaterialKeys){
    for(const field of ["stock","incoming"] as const)add(`${materialLabels[key]} · ${field==="stock"?"estoque reservado":"a receber"}`,previous.materialCoverage?.[key]?.[field]??0,next.materialCoverage?.[key]?.[field]??0);
  }
  return {at,author,changes,beforeTotal:Math.round(calculateWorkMaterials(previous).total*100)/100,afterTotal:Math.round(calculateWorkMaterials(next).total*100)/100};
}
