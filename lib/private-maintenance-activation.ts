import {PRIVATE_PLAN_MODULE,privatePlanHistory} from "./private-maintenance-plan-draft.ts";
import {previewPrivateMaintenancePlan,type PrivateMaintenanceDraft} from "./private-maintenance-plan.ts";
export const PRIVATE_PLAN_REVIEW_MODULE="Revisões de ativação de manutenção";
export const planApprovalEvidence=["Contrato assinado conferido","Aceite do cliente conferido"] as const;
type Row=Record<string,unknown>;
type State={_companyId?:unknown;_revision?:unknown;customers?:Row[];serviceOrders?:Row[];moduleRecords?:Record<string,Row[]>};
const note=(v:unknown,min:number,max:number):v is string=>typeof v==="string"&&v===v.trim()&&v.length>=min&&v.length<=max&&!/[\u0000-\u001f]/.test(v);
const operation=(v:unknown):v is string=>typeof v==="string"&&/^[a-zA-Z0-9_-]{8,100}$/.test(v);
export function planGenerationPreview(state:State,draftId:string,today:string){
 const modules=state.moduleRecords||{},drafts=modules[PRIVATE_PLAN_MODULE]??[],reviews=modules[PRIVATE_PLAN_REVIEW_MODULE]??[];
 if(!Array.isArray(drafts)||!Array.isArray(reviews))throw Error("Histórico de planos inconsistente.");
 const matching=drafts.filter(row=>row.id===draftId);
 if(matching.length!==1||typeof matching[0].contractId!=="string")throw Error("Rascunho não encontrado de forma única.");
 const row=matching[0],history=privatePlanHistory(drafts,String(row.contractId));
 if(history.at(-1)?.id!==draftId)throw Error("Este rascunho foi substituído. Confira a última revisão.");
 const draft=row.draft as PrivateMaintenanceDraft;
 if(draft.contractId!==row.contractId||draft.customerId!==row.customerId||!Number.isSafeInteger(row.version))throw Error("Vínculo do rascunho inconsistente.");
 const fresh=previewPrivateMaintenancePlan(draft,{customers:state.customers||[],titles:modules.Financeiro||[],orders:state.serviceOrders||[],pmoc:modules.PMOC||[]});
 const titleRows=fresh.billing.map(v=>({reference:"FIN-CTR-"+draft.contractId+"-"+String(v.number).padStart(2,"0"),number:v.number,dueDate:v.dueDate,amountCents:v.amountCents,transactionType:"Receber",status:"Previsto"}));
 const visitRows=fresh.visits.map(v=>({reference:"MAN-VISITA-"+draft.contractId+"-"+String(v.number).padStart(2,"0"),number:v.number,targetDate:v.plannedDate,service:v.service,scope:draft.scope,equipmentCount:v.equipmentCount,weekend:v.weekend,technician:null,time:null,status:"A definir"}));
 const prior=reviews.filter(r=>r.draftId===draftId);
 if(prior.length>1||prior.some(r=>r.status!=="Conferido para geração"||r.contractId!==draft.contractId||r.customerId!==draft.customerId||r.draftVersion!==row.version||!operation(r.operationId)||r.id!=="MAN-REVIEW-"+r.operationId))throw Error("Histórico de aprovação inconsistente.");
 const blockers:string[]=[];
 if(fresh.conflicts)blockers.push("Há títulos, OS ou PMOC vinculados a este identificador.");
 const presentTitles=modules.Financeiro||[],presentOrders=state.serviceOrders||[];
 if(titleRows.some(v=>presentTitles.some(t=>String(t.id).toUpperCase()===v.reference))||visitRows.some(v=>presentOrders.some(o=>[o.id,o.privateMaintenanceVisitKey].some(k=>String(k).toUpperCase()===v.reference))))blockers.push("Já existem referências previstas; confira antes de continuar.");
 if(!/^20\d{2}-\d{2}-\d{2}$/.test(today)||!Number.isFinite(Date.parse(today)))throw Error("Data da conferência indisponível.");
 if(titleRows.some(t=>t.dueDate<today)||visitRows.some(v=>v.targetDate<today))blockers.push("Há vencimentos ou visitas anteriores à data da conferência. Revise o plano.");
 return {draftId,contractId:draft.contractId,customerId:draft.customerId,customerName:fresh.customerName,draftVersion:Number(row.version),totalCents:fresh.totalCents,startDate:fresh.startDate,endDate:fresh.endDate,otherPlans:fresh.otherPlans,titleRows,visitRows,blockers,review:prior[0]??null,generated:false as const};
}
export function preparePrivatePlanActivationReview(state:State,data:Row,actor:string,now:string,operationId:string){
 if(typeof data.companyId!=="string"||!data.companyId||state._companyId!==undefined&&state._companyId!==data.companyId||!Number.isSafeInteger(data.stateRevision)||data.stateRevision!==state._revision)throw Error("Empresa ou revisão alterada. Atualize antes de conferir.");
 if(!note(data.draftId,1,160)||data.confirmed!==true||!planApprovalEvidence.some(e=>e===data.evidence)||!note(data.reference,4,100)||!note(data.reason,12,240)||!operation(operationId)||!note(actor,1,160)||!Number.isFinite(Date.parse(now)))throw Error("Confirme o aceite, referência e motivo da conferência.");
 const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(now));
 const plan=planGenerationPreview(state,data.draftId,today);
 if(data.draftVersion!==plan.draftVersion||data.contractId!==plan.contractId||data.customerId!==plan.customerId||data.totalCents!==plan.totalCents)throw Error("Dados do plano alterados. Refaça a conferência.");
 if(plan.blockers.length)throw Error(plan.blockers.join(" "));
 if(plan.review)throw Error("Esta revisão já foi conferida.");
 if(plan.otherPlans&&data.pmocReviewed!==true)throw Error("Confirme a ausência de sobreposição com PMOC.");
 const {review:_review,...snapshot}=plan;void _review;
 return {id:"MAN-REVIEW-"+operationId,operationId,draftId:plan.draftId,contractId:plan.contractId,customerId:plan.customerId,draftVersion:plan.draftVersion,status:"Conferido para geração",evidence:data.evidence,reference:data.reference,reason:data.reason,pmocReviewed:data.pmocReviewed===true,reviewedBy:actor,reviewedAt:now,snapshot};
}
