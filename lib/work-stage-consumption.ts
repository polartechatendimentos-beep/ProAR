import {normalizeWorkStatus,WORK_STATUSES} from "./work-status.ts";
import {MATERIAL_LABELS,estimateWorkMaterials,type WorkMaterialPlanning} from "./work-material-estimate.ts";
import {compositionProducts,compositionUnitQuantity,discreteCompositionUnit,stageCompositionUnit,workCompositionErrors} from "./work-stage-composition.ts";
import {workSourceProducts} from "./work-purchase-source.ts";
import {inspectWorkLocatedStock} from "./work-located-stock.ts";
type Row=Record<string,unknown>;
export const WORK_CONSUMPTION_STAGES=[
 {id:"frigorigena",label:"Rede frigorígena",from:"AG. FRIGORÍGENA",to:"AG. ACABAMENTO",keys:["copperQuarter","copperThreeEighth","insulationQuarter","insulationThreeEighth","pp"]},
 {id:"acabamento",label:"Acabamento da infraestrutura",from:"AG. ACABAMENTO",to:"AG. TUBULAÇÃO FORÇADA",keys:[]},
 {id:"tubulacao",label:"Tubulação de exaustão forçada",from:"AG. TUBULAÇÃO FORÇADA",to:"AG. ACABAMENTO EXAUSTÃO",keys:["exhaustPipe"]},
 {id:"acabamentoExaustao",label:"Acabamento da exaustão",from:"AG. ACABAMENTO EXAUSTÃO",to:"AG. EXAUSTOR",keys:[]},
 {id:"exaustor",label:"Instalação do exaustor",from:"AG. EXAUSTOR",to:"AG. TAMPA FRIGORÍGENA",keys:["exhaust"]},
 {id:"tampa",label:"Tampa frigorígena",from:"AG. TAMPA FRIGORÍGENA",to:"SERVIÇO CONCLUÍDO",keys:[]},
] as const;
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
const obj=(v:unknown):Row=>v&&typeof v==="object"&&!Array.isArray(v)?v as Row:{};
const rows=(v:unknown):Row[]=>Array.isArray(v)?v.map(obj):[];
const actualQty=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1e8&&Math.abs(v*1000-Math.round(v*1000))<1e-5;
export type StageCandidate={unitId:string;block:string;lot:number;stageId:string;eventId:string;date:string;label:string};
export function workStageCandidates(project:Row,map:Row):StageCandidate[]{
 const houses=rows(map.houses),blocks=rows(project.blocks);
 return houses.flatMap(h=>{
  const id=str(h.id),block=str(h.block),lot=Number(h.lot),matches=blocks.filter(b=>b.block===block);
  if(!id||block==="Áreas Comuns"||h.kind==="common"||!Number.isSafeInteger(lot)||lot<1||matches.length!==1||!Number.isSafeInteger(matches[0].houses)||lot>Number(matches[0].houses)||id!==block+"-"+String(lot).padStart(2,"0")||houses.filter(x=>x.id===id).length!==1)return [];
  // Each explicit completion stays available while subsequent recorded steps advance
  // without a reversal or an unverified jump. No status-only retroactive inference.
  const history=rows(h.history);
  const current=normalizeWorkStatus(h.status);
  if(!history.length||normalizeWorkStatus(history[0].status)!==current)return [];
  const result:StageCandidate[]=[];
  const seen=new Set<string>();
  let next=current;
  const rank=(value:unknown)=>WORK_STATUSES.findIndex(s=>s===normalizeWorkStatus(value));
  for(const event of history){
   const eventId=str(event.id),date=str(event.createdAt),previous=normalizeWorkStatus(event.previousStatus),status=normalizeWorkStatus(event.status);
   if(!eventId||history.filter(x=>x.id===eventId).length!==1||!Number.isFinite(Date.parse(date))||status!==next||rank(previous)<0||rank(status)<rank(previous)||rank(status)-rank(previous)>1)break;
   const stage=WORK_CONSUMPTION_STAGES.find(s=>s.from===previous&&s.to===status);
   if(stage&&!seen.has(stage.id)){seen.add(stage.id);result.push({unitId:id,block,lot,stageId:stage.id,eventId,date,label:stage.label});}
   next=previous;
  }
  return result;
 });
}
export function stageConsumptionPreview(plan:WorkMaterialPlanning|undefined,stageId:string,products:Row[],works:Row[],ledger:Row[],actual:Record<string,unknown>={},unitId=""){
 const stage=WORK_CONSUMPTION_STAGES.find(s=>s.id===stageId);
 if(!stage||!plan||plan.quantitiesConfirmed!==true)return {rows:[],issues:["Confirme a composição de materiais da obra."],ready:false};
 if(workCompositionErrors(plan.stageCompositions).length)return {rows:[],issues:["Ficha da obra precisa de conferência."],ready:false};
 const custom=plan.stageCompositions?.find(row=>row.stageId===stageId);
 if(custom){
  const catalog=compositionProducts(products),location=plan.inventoryLocationId??"";
  const items=custom.items.map(item=>{
   const product=catalog.find(p=>p.id===item.productId&&stageCompositionUnit(p.unitOfMeasure)===item.unit);
   const planned=compositionUnitQuantity(item,unitId),skipped=planned===0,quantity=actual[item.id],issues:string[]=[];
   const balance=product&&!item.customerSupplied&&!skipped?inspectWorkLocatedStock(works,ledger,location,item.productId):null;
   if(planned===null)issues.push("Confirme a opção desta casa na ficha da obra.");
   if(!product)issues.push("Produto ou unidade do cadastro mudou.");
   if(!item.customerSupplied&&!skipped){
    if(balance?.status!=="recorded")issues.push("Saldo da localização não comprovado.");
    if(!actualQty(quantity)||discreteCompositionUnit(item.unit)&&!Number.isInteger(quantity))issues.push("Informe a quantidade efetivamente utilizada.");
    if(actualQty(quantity)&&balance?.balance!==null&&balance?.balance!==undefined&&quantity>balance.balance+1e-8)issues.push("Saldo localizado insuficiente.");
   }
   return {key:item.id,label:str(product?.name)||item.productId,unit:item.unit,planned:planned??0,supplied:item.customerSupplied,skipped,productId:item.productId,actual:actualQty(quantity)?quantity:null,balance:balance?.balance??null,issues};
  });
  return {rows:items,issues:[],ready:items.some(x=>!x.supplied&&!x.skipped&&x.actual!==null&&x.actual>0)&&items.every(x=>!x.issues.length)};
 }
 if(!stage.keys.length)return {rows:[],issues:["Configure a ficha de materiais desta etapa para a obra."],ready:false};
 const perHouse={...plan,remainingFridgeHouses:stageId==="frigorigena"?1:0,remainingExhaustPipeHouses:stageId==="tubulacao"?1:0,remainingExhaustFinishHouses:stageId==="exaustor"?1:0};
 const estimate=estimateWorkMaterials(perHouse,1);
 if(estimate.errors.length||estimate.issues.some(i=>i.includes("metragem")||i.includes("fatores kg/m")||i.includes("metros por casa")))return {rows:[],issues:["Composição e conversões da etapa precisam de conferência."],ready:false};
 const ids=Object.entries(plan.materialCoverage??{}).map(([key,value])=>({key,id:value?.catalogProductId})).filter(x=>x.id);
 const items=estimate.rows.filter(row=>(stage.keys as readonly string[]).includes(row.key)).map(row=>{
  const supplied=row.supplied,productId=plan.materialCoverage?.[row.key]?.catalogProductId??"",location=plan.inventoryLocationId??"";
  const product=workSourceProducts(products,row.key).find(p=>p.id===productId);
  const balance=!supplied&&product?inspectWorkLocatedStock(works,ledger,location,productId):null;
  const issues:string[]=[];
  if(!supplied&&(!product||!productId||ids.filter(x=>x.id===productId).length!==1))issues.push("Vínculo de produto ausente ou ambíguo.");
  if(!supplied&&balance?.status!=="recorded")issues.push("Saldo da localização não comprovado.");
  const quantity=actual[row.key];
  if(!supplied&&(!actualQty(quantity)||row.unit==="un."&&!Number.isInteger(quantity)))issues.push("Informe a quantidade efetivamente usada (inclusive zero).");
  if(!supplied&&actualQty(quantity)&&balance?.balance!==null&&balance?.balance!==undefined&&quantity>balance.balance+1e-8)issues.push("Saldo localizado insuficiente.");
  return {key:row.key,label:MATERIAL_LABELS[row.key],unit:row.unit,planned:Math.round(row.quantity*1000)/1000,supplied,skipped:false,productId,actual:actualQty(quantity)?quantity:null,balance:balance?.balance??null,issues};
 });
 return {rows:items,issues:[],ready:items.some(x=>!x.supplied&&x.actual!==null&&x.actual>0)&&items.every(x=>!x.issues.length)};
}
