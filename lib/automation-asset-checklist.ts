export const checklistVersion=1 as const;
export const checklistItems=[
 {id:"identity",label:"Identificação do equipamento conferida",required:true},
 {id:"scope",label:"Escopo autorizado da OS conferido",required:true},
 {id:"procedure",label:"Procedimento e autorizações aplicáveis conferidos pelo responsável",required:true},
 {id:"evidence",label:"Evidências e registros da intervenção conferidos",required:true},
 {id:"pending",label:"Pendências e não conformidades registradas e encaminhadas",required:true},
 {id:"materials",label:"Materiais e devoluções conferidos quando aplicável",required:false},
 {id:"customer",label:"Confirmação do atendimento pelo cliente quando aplicável",required:false}
] as const;
export const criticalities=["unclassified","normal","high","critical"] as const;
export type Criticality=typeof criticalities[number];
export type ChecklistAnswer={id:string;status:"ok"|"issue"|"na"|"pending";note:string};
type Asset={id?:unknown;customerId?:unknown;status?:unknown;name?:unknown};
type Order={id?:unknown;customerId?:unknown;status?:unknown;equipmentId?:unknown;equipmentIds?:unknown};
const idOk=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=200&&v.trim()===v;
export function assetChecklistContext(assets:readonly Asset[],orders:readonly Order[],assetId:string,orderId:string){
 if(!idOk(assetId)||!idOk(orderId)||assets.length>10000||orders.length>10000)throw Error("Referências inválidas.");
 const aa=assets.filter(a=>a?.id===assetId),oo=orders.filter(o=>o?.id===orderId);
 if(aa.length!==1||oo.length!==1)throw Error("Equipamento ou OS inexistente ou duplicado.");
 const a=aa[0],o=oo[0];
 if(/^(inativ|baixad|desativ|descartad)/i.test(String(a.status??""))||!["Agendada","Em andamento"].includes(String(o.status)))throw Error("Equipamento inativo ou OS não elegível para revisão.");
 const links=[...(Array.isArray(o.equipmentIds)?o.equipmentIds:[]),...(o.equipmentId==null||o.equipmentId===""?[]:[o.equipmentId])];
 if(!idOk(a.customerId)||!idOk(o.customerId)||a.customerId!==o.customerId||!links.includes(assetId)||links.some(l=>!idOk(l)))throw Error("Vínculo explícito da OS com o ativo não confirmado.");
 return {assetId,orderId,assetName:typeof a.name==="string"?a.name.slice(0,200):assetId,orderStatus:String(o.status),persisted:false as const};
}
export type ChecklistContext=ReturnType<typeof assetChecklistContext>;
export function reviewChecklist(context:ChecklistContext,criticality:Criticality,reason:string,answers:readonly ChecklistAnswer[]){
 if(!idOk(context.assetId)||!idOk(context.orderId)||context.persisted!==false||!criticalities.includes(criticality)||typeof reason!=="string"||reason.length>2000||answers.length!==checklistItems.length)throw Error("Revisão inválida.");
 if(criticality!=="unclassified"&&!reason.trim())throw Error("Justifique a criticidade proposta.");
 const byId=new Map<string,ChecklistAnswer>();
 for(const a of answers){if(!a||byId.has(a.id)||!["ok","issue","na","pending"].includes(a.status)||typeof a.note!=="string"||a.note.length>2000)throw Error("Resposta inválida ou duplicada.");byId.set(a.id,a);}
 const checked=checklistItems.map(item=>{
  const a=byId.get(item.id);if(!a||a.status==="na"&&item.required||(["issue","na"].includes(a.status)&&!a.note.trim()))throw Error("Resposta incompatível ou sem justificativa.");
  return {id:item.id,status:a.status,note:a.note.trim()};
 });
 const pending=checked.filter(a=>a.status==="pending").length,issues=checked.filter(a=>a.status==="issue").length;
 return {version:checklistVersion,assetId:context.assetId,orderId:context.orderId,criticality,reason:reason.trim(),answers:checked,pending,issues,complete:pending===0,needsSupervisorReview:true as const,eligibleForAutomaticClosure:false as const,persisted:false as const};
}
