import {MATERIAL_KEYS,MATERIAL_LABELS,type WorkMaterialPlanning,type MaterialKey} from "./work-material-estimate.ts";
import {workStockLocations,inspectWorkLocatedStock} from "./work-located-stock.ts";
import {workSourceProducts} from "./work-purchase-source.ts";
type Row=Record<string,unknown>;
export type CountEvidence={material:MaterialKey;label:string;productId:string;productName:string;locationId:string;unit:string;balance:number|null;movements:number;status:"recorded"|"unlinked"|"review"|"noEvidence"};
export type WorkCount={id:string;createdAt:string;createdBy:string;evidence:CountEvidence;counted:number;difference:number|null;note:string;status:"Pendente"|"Conferida"|"Liberada para análise de ajuste"|"Rejeitada";review?:{at:string;by:string;reason:string}};
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
const safeText=(v:unknown,max:number)=>typeof v==="string"&&!!str(v)&&str(v).length<=max&&!/[\x00-\x1f\x7f]/.test(v);
const quantity=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1e8&&Math.abs(v*1000-Math.round(v*1000))<1e-5;
const fail=(error:string,status=422)=>({ok:false as const,error,status});
export function workCountOptions(plan:WorkMaterialPlanning|undefined,products:Row[],works:Row[],ledger:Row[]):CountEvidence[]{
 const locationId=plan?.inventoryLocationId;
 if(!locationId||!workStockLocations(works).some(w=>w.id===locationId))return [];
 const mapped=MATERIAL_KEYS.map(key=>({key,id:plan?.materialCoverage?.[key]?.catalogProductId}));
 return mapped.flatMap(({key,id})=>{
  if(!id||mapped.filter(row=>row.id===id).length!==1)return [];
  const product=workSourceProducts(products,key).find(p=>p.id===id);
  if(!product)return [];
  const balance=inspectWorkLocatedStock(works,ledger,locationId,id);
  return [{material:key,label:MATERIAL_LABELS[key],productId:id,productName:str(product.name)||MATERIAL_LABELS[key],locationId,unit:key==="copperQuarter"||key==="copperThreeEighth"?"kg":key==="exhaust"||key==="finish"?"un.":"m",...balance}];
 });
}
export function mutateWorkCount(records:WorkCount[],options:CountEvidence[],body:Row,author:string,now:string,canReview:boolean){
 if(!Array.isArray(records)||records.some(r=>!r||!str(r.id)||!r.evidence||!quantity(r.counted)||!["Pendente","Conferida","Liberada para análise de ajuste","Rejeitada"].includes(r.status))||new Set(records.map(r=>r.id)).size!==records.length)return fail("Histórico de inventário precisa de conferência.",409);
 const id=str(body.countId),action=str(body.action);
 if(!safeText(body.countId,100))return fail("Identificador inválido.");
 const existing=records.find(r=>r.id===id);
 if(action==="count_create"){
  if(existing)return fail("Contagem já registrada. Atualize a lista.",409);
  if(records.length>=200)return fail("Limite de histórico atingido. Solicite conferência administrativa.",409);
  const evidence=options.find(row=>row.material===body.material);
  if(!evidence||!quantity(body.counted)||evidence.unit==="un."&&!Number.isInteger(body.counted)||!safeText(body.note,300))return fail("Informe material vinculado, quantidade física e observação.");
  if(records.some(r=>r.status==="Pendente"&&r.evidence.locationId===evidence.locationId&&r.evidence.productId===evidence.productId))return fail("Já existe contagem pendente desta localização e produto.",409);
  const difference=evidence.balance===null?null:Math.round((body.counted-evidence.balance)*1000)/1000;
  const entry:WorkCount={id,createdAt:now,createdBy:author,evidence,counted:body.counted,difference,note:str(body.note),status:"Pendente"};
  return {ok:true as const,records:[entry,...records]};
 }
 if(action!=="count_review"&&action!=="count_reject")return fail("Ação inválida.",400);
 if(!canReview)return fail("Sem permissão para revisar o inventário.",403);
 if(!existing)return fail("Contagem não encontrada.",404);
 if(existing.status!=="Pendente")return fail("Contagem já revisada.",409);
 if(!safeText(body.reason,300))return fail("Informe o motivo da decisão.");
 let status:WorkCount["status"]="Rejeitada";
 if(action==="count_review"){
  const live=options.find(row=>row.material===existing.evidence.material);
  if(!live||live.locationId!==existing.evidence.locationId||live.productId!==existing.evidence.productId||live.unit!==existing.evidence.unit||live.status!=="recorded"||live.balance===null||existing.evidence.status!=="recorded"||live.balance!==existing.evidence.balance||live.movements!==existing.evidence.movements||existing.difference===null)return fail("Saldo, localização ou vínculo mudou ou não foi comprovado. Rejeite e registre nova contagem.",409);
  status=existing.difference===0?"Conferida":"Liberada para análise de ajuste";
 }
 return {ok:true as const,records:records.map(r=>r.id===id?{...r,status,review:{at:now,by:author,reason:str(body.reason)}}:r)};
}
