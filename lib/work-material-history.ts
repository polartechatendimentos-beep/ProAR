import type {WorkMaterialPlanning} from "./work-material-estimate";

export type MaterialPlanningHistoryEntry={revision:number;at:string;author:string;changes:{label:string;before:string;after:string}[]};
const fields={
 remainingFridgeHouses:"Casas · frigorígena",remainingExhaustPipeHouses:"Casas · tubulação de exaustão",remainingExhaustFinishHouses:"Casas · acabamento",lossPercent:"Perdas (%)",
 copperKgPrice:"Cobre geral (R$/kg)",copperQuarterKgPrice:"Cobre 1/4 (R$/kg)",copperThreeEighthKgPrice:"Cobre 3/8 (R$/kg)",copperQuarterKgPerMeter:"Cobre 1/4 (kg/m)",copperThreeEighthKgPerMeter:"Cobre 3/8 (kg/m)",insulationQuarterPriceMeter:"Isolamento 1/4 (R$/m)",insulationThreeEighthPriceMeter:"Isolamento 3/8 (R$/m)",ppPriceMeter:"Cabo PP (R$/m)",exhaustUnitPrice:"Exaustor (R$/un.)",exhaustFinishUnitPrice:"Acabamento (R$/un.)",exhaustPipePriceMeter:"Tubulação exaustão (R$/m)",exhaustPipeMetersPerHouse:"Exaustão (m/casa)",quantitiesConfirmed:"Quantidades confirmadas",inventoryLocationId:"Localização de estoque vinculada",
} as const;
const materials={copperQuarter:"Cobre 1/4 (kg)",copperThreeEighth:"Cobre 3/8 (kg)",insulationQuarter:"Isolamento 1/4 (m)",insulationThreeEighth:"Isolamento 3/8 (m)",pp:"Cabo PP (m)",exhaust:"Exaustor (un.)",finish:"Acabamento (un.)",exhaustPipe:"Tubulação exaustão (m)"} as const;
const coverageFields={reserved:"reservado",incoming:"a receber",reservationRef:"referência da reserva",purchaseRef:"referência do pedido",expectedDate:"previsão de chegada",catalogProductId:"produto vinculado",purchaseId:"compra vinculada",purchaseItemId:"item da compra vinculado"} as const;
const display=(value:unknown)=>typeof value==="number"&&Number.isFinite(value)?String(value):typeof value==="boolean"?(value?"Sim":"Não"):typeof value==="string"&&value?value.slice(0,120):"—";
const obj=(value:unknown):Record<string,unknown>=>value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};
const roomRows=(value:unknown)=>Array.isArray(value)?value.slice(0,100).map(obj):[];
/** Generates a bounded, server-authoritative history entry; no stock transaction. */
export function materialPlanningHistory(previous:unknown,next:WorkMaterialPlanning,author:string,revision:number,at:string):MaterialPlanningHistoryEntry|null{
 const old=obj(previous),changes:MaterialPlanningHistoryEntry["changes"]=[];
 const add=(label:string,before:unknown,after:unknown)=>{const a=display(before),b=display(after);if(a!==b)changes.push({label,before:a,after:b});};
 for(const key of Object.keys(fields) as (keyof typeof fields)[])add(fields[key],old[key],next[key]);
 const oldRooms=roomRows(old.environments),newRooms=roomRows(next.environments);
 const byId=(rooms:Record<string,unknown>[])=>new Map(rooms.filter(r=>typeof r.id==="string").map(r=>[r.id,r]));
 const prior=byId(oldRooms),later=byId(newRooms);
 for(const id of new Set([...prior.keys(),...later.keys()])){
  const a=prior.get(id),b=later.get(id);
  const describe=(row:Record<string,unknown>|undefined)=>row?`${display(row.name)}: ${display(row.copperMeters)} m`:"—";
  add("Ambiente",describe(a),describe(b));
 }
 const oldCoverage=obj(old.materialCoverage);
 const oldSupplied=Array.isArray(old.customerSuppliedMaterials)?old.customerSuppliedMaterials:[];
 for(const key of Object.keys(materials) as (keyof typeof materials)[]){
  const a=obj(oldCoverage[key]),b=next.materialCoverage?.[key];
  for(const field of Object.keys(coverageFields) as (keyof typeof coverageFields)[]){
   const defaultValue=field==="reserved"||field==="incoming"?0:undefined;
   add(materials[key]+" · "+coverageFields[field],a[field]??defaultValue,b?.[field]??defaultValue);
  }
  add(materials[key]+" · cliente fornece",oldSupplied.includes(key),next.customerSuppliedMaterials?.includes(key)??false);
 }
 const oldStages=Array.isArray(old.stageCompositions)?old.stageCompositions:[];\n const newStages=next.stageCompositions??[];\n if(JSON.stringify(oldStages)!==JSON.stringify(newStages))changes.push({label:"Ficha de consumo por etapa",before:oldStages.length+" etapa(s) · "+oldStages.map(s=>{const stage=obj(s);return String(stage.stageId)+" ("+(Array.isArray(stage.items)?stage.items.length:0)+")";}).join(", "),after:newStages.length+" etapa(s) · "+newStages.map(s=>s.stageId+" ("+s.items.length+")").join(", ")});\n if(!changes.length)return null;
 return {revision,at,author:author.slice(0,120),changes};
}
