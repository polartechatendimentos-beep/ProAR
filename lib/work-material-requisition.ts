import {legacyMaterialReplaced} from "./work-stage-composition.ts";
import {estimateWorkMaterials,estimateWorkPurchases,MATERIAL_KEYS,type MaterialKey,type WorkMaterialPlanning} from "./work-material-estimate.ts";
import {WORK_STATUSES} from "./work-status.ts";
type Row=Record<string,unknown>;
export type WorkRequisition={id:string;scope:"obra"|"etapa"|"casa";reference:string;note:string;status:"Pendente"|"Aprovada para cotação"|"Rejeitada"|"Cancelada";createdAt:string;createdBy:string;items:{material:MaterialKey;quantity:number;unit:string;catalogProductId?:string}[];review?:{at:string;by:string;reason:string}};
const obj=(v:unknown):Row=>v&&typeof v==="object"&&!Array.isArray(v)?v as Row:{};
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
const bounded=(v:unknown,max:number)=>typeof v==="string"&&v.trim().length<=max&&!/[\x00-\x1f\x7f]/.test(v);
const qty=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>0&&v<=1e8;
const fail=(error:string,status=422)=>({ok:false as const,error,status});
const list=(value:unknown):WorkRequisition[]=>Array.isArray(value)?value as WorkRequisition[]:[];
export function requisitionCommitted(records:WorkRequisition[],key:MaterialKey){
 return records.filter(r=>r.status==="Pendente"||r.status==="Aprovada para cotação").reduce((sum,r)=>sum+r.items.filter(i=>i.material===key).reduce((n,i)=>n+i.quantity,0),0);
}
export function mutateWorkRequisition(project:Row,body:Row,author:string,now:string,canReview:boolean){
 const records=list(project.materialRequisitions);
 if(records.some(r=>!r||typeof r.id!=="string"||!Array.isArray(r.items)||r.items.some(i=>!i||!MATERIAL_KEYS.includes(i.material)||!qty(i.quantity))))return fail("Histórico de requisições precisa de conferência.",409);
 const action=str(body.action),id=str(body.requisitionId);
 if(!id||id.length>100||!bounded(body.requisitionId,100))return fail("Identificação da requisição inválida.");
 if(!["requisition_create","requisition_approve","requisition_reject","requisition_cancel"].includes(action))return fail("Ação inválida.",400);
 const existing=records.find(r=>r.id===id);
 if(action!=="requisition_create"){
  if(!existing)return fail("Requisição não encontrada.",404);
  if(existing.status!=="Pendente")return fail("A requisição já foi revisada.",409);
  if(action==="requisition_cancel"?existing.createdBy!==author&&!canReview:!canReview)return fail("Sem permissão para revisar esta requisição.",403);
  if(!bounded(body.reason,300)||!str(body.reason))return fail("Informe o motivo da decisão.");
  if(action==="requisition_approve"){
   const blocks=Array.isArray(project.blocks)?project.blocks.map(obj):[];
   if(!project.materialPlanning||!blocks.length||blocks.some(b=>!Number.isSafeInteger(b.houses)||Number(b.houses)<0))return fail("Planejamento precisa ser revisto.");
   const plan=project.materialPlanning as WorkMaterialPlanning,calc=estimateWorkMaterials(plan,blocks.reduce((sum,b)=>sum+Number(b.houses),0));
   if(!calc.complete)return fail("Confirme o planejamento atualizado antes de aprovar.");
   const forecast=estimateWorkPurchases(plan,calc);
   if(existing.items.some(i=>{const row=forecast.rows.find(r=>r.key===i.material);return !row||row.supplied||legacyMaterialReplaced(plan.stageCompositions,i.material)||requisitionCommitted(records,i.material)>row.buy+1e-8||i.catalogProductId!== (plan.materialCoverage?.[i.material]?.catalogProductId||undefined);} ))return fail("A previsão ou o vínculo mudou; revise as requisições antes de aprovar.",409);
  }
  const status:WorkRequisition["status"]=action==="requisition_approve"?"Aprovada para cotação":action==="requisition_reject"?"Rejeitada":"Cancelada";
  return {ok:true as const,records:records.map(r=>r.id===id?{...r,status,review:{at:now,by:author,reason:str(body.reason)}}:r)};
 }
 if(existing)return fail("Requisição já registrada. Atualize a lista.",409);
 if(records.length>=100)return fail("Limite de requisições desta obra atingido. Consulte a equipe antes de criar outra.");
 const scope=str(body.scope),reference=str(body.reference),note=str(body.note);
 if(!["obra","etapa","casa"].includes(scope)||!bounded(body.reference,100)||!bounded(body.note,300)||!note)return fail("Informe o destino da necessidade e a justificativa.");
 const blocks=Array.isArray(project.blocks)?project.blocks.map(obj):[];
 if(scope==="etapa"&&(!WORK_STATUSES.includes(reference as typeof WORK_STATUSES[number])||reference==="SERVIÇO CONCLUÍDO"))return fail("Etapa inválida.");
 if(scope==="casa"&&!blocks.some(b=>{const block=str(b.block),n=Number(b.houses);if(!block||!Number.isSafeInteger(n)||n<=0)return false;const prefix=block+"-";if(!reference.startsWith(prefix))return false;const lot=Number(reference.slice(prefix.length));return Number.isSafeInteger(lot)&&lot>=1&&lot<=n&&reference===prefix+String(lot).padStart(2,"0");}))return fail("Casa não pertence à obra.");
 if(!project.materialPlanning||!blocks.length)return fail("Salve primeiro o planejamento de materiais.");
 if(blocks.some(b=>!Number.isSafeInteger(b.houses)||Number(b.houses)<0))return fail("Revise as quantidades de casas.");
 const plan=project.materialPlanning as WorkMaterialPlanning,estimate=estimateWorkMaterials(plan,blocks.reduce((sum,b)=>sum+Number(b.houses),0));
 if(estimate.errors.length||!estimate.complete)return fail("Confirme o planejamento de materiais antes de requisitar.");
 const purchase=estimateWorkPurchases(plan,estimate);
 if(!Array.isArray(body.items)||!body.items.length||body.items.length>MATERIAL_KEYS.length)return fail("Selecione os materiais e suas quantidades.");
 const items:WorkRequisition["items"]=[],seen=new Set<string>();
 for(const raw of body.items){
  const i=obj(raw),key=i.material as MaterialKey;
  const row=purchase.rows.find(r=>r.key===key);
  if(!row||row.supplied||legacyMaterialReplaced(plan.stageCompositions,key)||seen.has(key)||!qty(i.quantity)||(["exhaust","finish"].includes(key)&&!Number.isInteger(i.quantity)))return fail("Material ou quantidade inválida.");
  const remaining=Math.max(0,row.buy-requisitionCommitted(records,key));
  if(i.quantity>remaining+1e-8)return fail("A quantidade excede a previsão de compra ainda não requisitada.");
  seen.add(key);items.push({material:key,quantity:i.quantity,unit:row.unit,catalogProductId:plan.materialCoverage?.[key]?.catalogProductId||undefined});
 }
 const entry:WorkRequisition={id,scope:scope as WorkRequisition["scope"],reference:scope==="obra"?"":reference,note,status:"Pendente",createdAt:now,createdBy:author,items};
 return {ok:true as const,records:[entry,...records]};
}
