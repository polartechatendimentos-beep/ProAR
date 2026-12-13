import {reviewChecklist,type ChecklistContext,type ChecklistAnswer,type Criticality} from "./automation-asset-checklist.ts";
export type ReviewContext=ChecklistContext&{contextHash:string};
export type Submission={version:1;requestId:string;assetId:string;orderId:string;contextHash:string;criticality:Criticality;reason:string;answers:ChecklistAnswer[]};
export const validRequestId=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
export const validContextHash=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{64}$/.test(v);
export function normalizeSubmission(input:unknown,context:ReviewContext):Submission{
 if(!input||typeof input!=="object")throw Error("Envio inválido.");
 const x=input as Partial<Submission>;
 if(x.version!==1||!validRequestId(x.requestId)||x.assetId!==context.assetId||x.orderId!==context.orderId||!validContextHash(x.contextHash)||x.contextHash!==context.contextHash||!Array.isArray(x.answers)||typeof x.reason!=="string")throw Error("Referências ou versão do contexto não confirmadas.");
 const r=reviewChecklist(context,x.criticality as Criticality,x.reason,x.answers);
 if(!r.complete)throw Error("Responda todos os itens antes de encaminhar.");
 return {version:1,requestId:x.requestId,assetId:r.assetId,orderId:r.orderId,contextHash:x.contextHash,criticality:r.criticality,reason:r.reason,answers:r.answers};
}
export function decisionAllowed(author:string,reviewer:string,status:string,submission:Submission,decision:"accepted"|"returned",reason:string){
 if(!author||!reviewer||author.trim().toLocaleLowerCase("pt-BR")===reviewer.trim().toLocaleLowerCase("pt-BR")||status!=="pending"||!["accepted","returned"].includes(decision)||typeof reason!=="string"||!reason.trim()||reason.length>2000)throw Error("Decisão exige outro responsável, justificativa e revisão pendente.");
 if(decision==="accepted"&&(submission.criticality==="unclassified"||submission.answers.some(a=>a.status==="issue"||a.status==="pending")))throw Error("Classificação ausente ou não conformidade exige devolução e nova revisão.");
 return {decision,reason:reason.trim(),closesOrder:false as const};
}
export function readSubmissionFile(raw:string,context:ReviewContext){
 if(typeof raw!=="string"||raw.length>100000)throw Error("Arquivo acima do limite.");
 let x:unknown;try{x=JSON.parse(raw);}catch{throw Error("Arquivo inválido.");}
 return normalizeSubmission(x,context);
}
