import {WORK_STATUSES,normalizeWorkStatus} from "./work-status.ts";
import {WORK_CONSUMPTION_STAGES} from "./work-stage-consumption.ts";
import {compositionProducts,compositionUnitQuantity,stageCompositionUnit,workCompositionErrors,workCompositionHouseIds} from "./work-stage-composition.ts";
import {estimateWorkMaterials,estimateWorkPurchases,compatibleMaterialUnit,type WorkMaterialPlanning,type MaterialKey} from "./work-material-estimate.ts";
import {inspectWorkLocatedStock} from "./work-located-stock.ts";
type Row=Record<string,unknown>;
type DemandRow={key:string;productId:string;name:string;unit:string;required:number;legacyIncoming:number;legacyReserved:number;unresolved:number;pastUnposted:number;issues:string[];stages:Record<string,number>;balance:number|null;shortage:number|null;cost:number|null};
const obj=(v:unknown):Row=>v&&typeof v==="object"&&!Array.isArray(v)?v as Row:{};
const rows=(v:unknown):Row[]=>Array.isArray(v)?v.map(obj):[];
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
const round=(n:number)=>Math.round(n*1000)/1000;
const rank=(status:unknown)=>WORK_STATUSES.findIndex(s=>s===normalizeWorkStatus(status));
const LEGACY_STAGE:Record<MaterialKey,string>={copperQuarter:"frigorigena",copperThreeEighth:"frigorigena",insulationQuarter:"frigorigena",insulationThreeEighth:"frigorigena",pp:"frigorigena",exhaustPipe:"tubulacao",exhaust:"exaustor",finish:"acabamentoExaustao"};
/** Combined advisory purchase demand, never a reservation, allocation, or PO. */
export function workCompositionPurchaseForecast(project:Row,map:Row,products:Row[],works:Row[],ledger:Row[],canSeeCost=false){
 const plan=project.materialPlanning as WorkMaterialPlanning|undefined,errors:string[]=[],demands=new Map<string,DemandRow>();
 const unitIds=workCompositionHouseIds(project.blocks),rawHouses=rows(map.houses);
 if(!plan?.stageCompositions?.length||workCompositionErrors(plan.stageCompositions,unitIds).length||!unitIds.length||new Set(unitIds).size!==unitIds.length)return {rows:[],errors:["Confirme as fichas e as unidades cadastradas da obra."],unknownHouses:0,optionalPending:0,suppliedOccurrences:0,complete:false,total:null};
 const stages=plan.stageCompositions,configured=new Set(stages.map(x=>x.stageId)),catalog=compositionProducts(products);
 const known=new Map<string,Row>();let unknownHouses=0,optionalPending=0,suppliedOccurrences=0;
 for(const id of unitIds){
  const matches=rawHouses.filter(h=>h.id===id&&h.kind!=="common"&&h.block!=="Áreas Comuns"&&typeof h.block==="string"&&Number.isSafeInteger(h.lot)&&h.id===h.block+"-"+String(h.lot).padStart(2,"0"));
  if(matches.length!==1||rank(matches[0].status)<0){unknownHouses++;continue;}
  known.set(id,matches[0]);
 }
 if(unknownHouses)errors.push("Existem casas sem status único confirmado; demanda parcial.");
 if(plan.quantitiesConfirmed!==true)errors.push("Planejamento não confirmado; revise antes de comprar.");
 const add=(productId:string,name:string,unit:string,stage:string,qty:number,incoming=0,reserved=0,unresolved=0,past=0,unlinkedKey="")=>{
  const product=catalog.find(p=>p.id===productId&&stageCompositionUnit(p.unitOfMeasure)===unit);
  const key=product?productId+"::"+unit:"unlinked:"+unlinkedKey+"::"+unit;
  const line=demands.get(key)??{key,productId:product?productId:"",name:product?str(product.name)||productId:name,unit,required:0,legacyIncoming:0,legacyReserved:0,unresolved:0,pastUnposted:0,issues:product?[]:["Produto ou unidade não vinculados no catálogo."],stages:{},balance:null,shortage:null,cost:null};
  line.required=round(line.required+qty);line.legacyIncoming=round(line.legacyIncoming+incoming);line.legacyReserved=round(line.legacyReserved+reserved);line.unresolved+=unresolved;line.pastUnposted+=past;
  line.stages[stage]=round((line.stages[stage]??0)+qty);demands.set(key,line);
 };
 for(const config of stages){
  const stage=WORK_CONSUMPTION_STAGES.find(s=>s.id===config.stageId);
  if(!stage){errors.push("Etapa sem regra de transição.");continue;}
  const from=rank(stage.from);
  for(const item of config.items){
   for(const [unitId,house] of known){
    const pending=rank(house.status)<=from;
    const qty=compositionUnitQuantity(item,unitId);
    if(pending){
     if(qty===null){optionalPending++;if(!item.customerSupplied)add(item.productId,item.productId,item.unit,config.stageId,0,0,0,1,0,config.stageId+":"+item.id);continue;}
     if(qty===0)continue;
     if(item.customerSupplied){suppliedOccurrences++;continue;}
     add(item.productId,item.productId,item.unit,config.stageId,qty,0,0,0,0,config.stageId+":"+item.id);
    }else if(!item.customerSupplied&&qty!==0){
     // Past stage without tracked withdrawal may already have been consumed manually.
     // Never deduct that quantity or treat the localized book balance as fully free.
     const posted=ledger.some(m=>m.workProjectId===project.id&&m.workUnitId===unitId&&m.workStageId===config.stageId&&m.workStageWithdrawalKey);
     if(!posted)add(item.productId,item.productId,item.unit,config.stageId,0,0,0,0,1,config.stageId+":"+item.id);
    }
   }
  }
 }
 const legacy=estimateWorkMaterials(plan,unitIds.length);
 if(legacy.errors.length)errors.push("Composição padrão possui dados inválidos.");
 else {
  const estimate=estimateWorkPurchases(plan,legacy);
  for(const row of estimate.rows){
   if(configured.has(LEGACY_STAGE[row.key])||row.supplied||row.required<=0)continue;
   const entry=plan.materialCoverage?.[row.key],productId=entry?.catalogProductId??"";
   const product=catalog.find(p=>p.id===productId&&compatibleMaterialUnit(p.unitOfMeasure,row.key));
   add(product?productId:"",row.label,row.unit,LEGACY_STAGE[row.key],row.required,row.incoming,row.reserved,0,0,"legacy:"+row.key);
  }
  if(estimate.rows.some(row=>!configured.has(LEGACY_STAGE[row.key])&&row.required>0&&!row.supplied))errors.push("Etapas sem ficha usam quantidades manuais da previsão padrão. Confira os saldos e chegadas já informados.");
 }
 const output=[...demands.values()];
 for(const line of output){
  if(line.unresolved)line.issues.push("Escolha opcional de casa pendente.");
  if(line.pastUnposted)line.issues.push("Etapa anterior sem baixa vinculada; confira o saldo antes de comprar.");
  if(line.productId){
   const balance=inspectWorkLocatedStock(works,ledger,plan.inventoryLocationId??"",line.productId);
   line.balance=balance.balance;
   if(balance.status!=="recorded")line.issues.push("Saldo de localização não comprovado.");
   if(balance.status==="recorded"&&!line.pastUnposted&&!line.unresolved&&!unknownHouses&&plan.quantitiesConfirmed===true){
    line.shortage=round(Math.max(0,line.required-(balance.balance??0)));
    const cost=catalog.find(p=>p.id===line.productId)?.cost;
    if(canSeeCost&&typeof cost==="number"&&Number.isFinite(cost)&&cost>0)line.cost=Math.round(line.shortage*cost*100)/100;
    if(line.shortage===0)line.cost=canSeeCost?0:null;
   }
  }
 }
 output.sort((a,b)=>Number(b.issues.length>0)-Number(a.issues.length>0)||a.name.localeCompare(b.name,"pt-BR"));
 const complete=errors.length===0&&optionalPending===0&&output.every(row=>row.shortage!==null);
 return {rows:output,errors,unknownHouses,optionalPending,suppliedOccurrences,complete,total:complete&&canSeeCost&&output.every(r=>r.cost!==null)?Math.round(output.reduce((s,r)=>s+(r.cost??0),0)*100)/100:null};
}
