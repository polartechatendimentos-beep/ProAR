import {previewPrivateMaintenancePlan,type PrivateMaintenanceDraft} from "./private-maintenance-plan.ts";
export const PRIVATE_PLAN_MODULE="Planos privados de manutenção";
export const privatePlanPermissions=["comercial.editar","financeiro.visualizar","financeiro.editar","aprovacoes.aprovar"] as const;
type Row=Record<string,unknown>;
const key=(v:unknown)=>typeof v==="string"?v.trim().toUpperCase():"";
const note=(v:unknown,min:number,max:number):v is string=>typeof v==="string"&&v===v.trim()&&v.length>=min&&v.length<=max&&!/[\u0000-\u001f]/.test(v);
const operation=(v:unknown):v is string=>typeof v==="string"&&/^[a-zA-Z0-9_-]{8,100}$/.test(v);
export function privatePlanHistory(rows:Row[],contractId:string){
 const history=rows.filter(r=>key(r.contractId)===key(contractId)).slice().sort((a,b)=>Number(a.version)-Number(b.version));
 if(new Set(rows.map(r=>r.id)).size!==rows.length||history.some((r,i)=>!operation(r.operationId)||r.id!=="MAN-DRAFT-"+r.operationId||r.status!=="Rascunho"||r.contractId!==key(contractId)||r.version!==i+1||r.supersedes!==(i?history[i-1].id:null)||typeof r.customerId!=="string"||!r.draft||typeof r.draft!=="object"||r.customerId!==history[0].customerId))throw Error("Histórico do plano inconsistente. Confira com o gestor.");
 return history;
}
export function preparePrivatePlanDraft(state:{_companyId?:unknown;_revision?:unknown;customers?:Row[];serviceOrders?:Row[];moduleRecords?:Record<string,Row[]>},data:Row,actor:string,now:string,operationId:string){
 if(typeof data.companyId!=="string"||!data.companyId||state._companyId!==undefined&&state._companyId!==data.companyId||!Number.isSafeInteger(data.stateRevision)||data.stateRevision!==state._revision)throw Error("Empresa ou revisão alterada. Atualize antes de salvar.");
 if(!data.draft||typeof data.draft!=="object"||Array.isArray(data.draft)||data.confirmed!==true||!note(data.reason,12,240)||!operation(operationId)||!note(actor,1,160)||!Number.isFinite(Date.parse(now)))throw Error("Confirme os dados e o motivo do rascunho.");
 const raw=data.draft as PrivateMaintenanceDraft;
 // Explicit field projection: clients cannot inject approval, schedule, or ledger fields.
 const draft:PrivateMaintenanceDraft={contractId:key(raw.contractId),customerId:raw.customerId,service:raw.service,scope:raw.scope,equipmentCount:raw.equipmentCount,startDate:raw.startDate,firstDue:raw.firstDue,firstVisit:raw.firstVisit,monthlyCents:raw.monthlyCents,renewalAdjustmentBp:raw.renewalAdjustmentBp};
 const modules=state.moduleRecords||{}, rows=modules[PRIVATE_PLAN_MODULE]??[];
 if(!Array.isArray(rows))throw Error("Histórico de planos inconsistente.");
 if((modules["Ativações de manutenção"]||[]).some(r=>key(r.contractId)===draft.contractId))throw Error("Plano já ativado. Preserve o histórico.");
 const preview=previewPrivateMaintenancePlan(draft,{customers:state.customers||[],titles:modules.Financeiro||[],orders:state.serviceOrders||[],pmoc:modules.PMOC||[]});
 if(preview.conflicts)throw Error("Este contrato já possui vínculos. Não é possível registrar um novo rascunho.");
 if(preview.otherPlans&&data.pmocReviewed!==true)throw Error("Confirme a conferência dos planos PMOC existentes.");
 const history=privatePlanHistory(rows,draft.contractId),prior=history.at(-1);
 if(data.expectedPreviousId!==(prior?.id??null)||rows.some(r=>r.id==="MAN-DRAFT-"+operationId))throw Error("Histórico alterado. Atualize e confira o plano anterior.");
 if(prior&&prior.customerId!==draft.customerId)throw Error("O cliente vinculado não pode ser trocado. Use outro identificador.");
 if(prior&&JSON.stringify(prior.draft)===JSON.stringify(draft))throw Error("Este rascunho já está registrado.");
 return {id:"MAN-DRAFT-"+operationId,operationId,contractId:draft.contractId,customerId:draft.customerId,customerName:preview.customerName,status:"Rascunho",draft,preview,reason:data.reason,pmocReviewed:data.pmocReviewed===true,supersedes:prior?.id??null,version:history.length+1,recordedBy:actor,recordedAt:now};
}
export function privatePlanReserved(rows:Row[],contractId:unknown){const id=key(contractId);return !!id&&rows.some(r=>key(r.contractId)===id);}
export function privatePlanLinkReserved(rows:Row[],record:Row){
 return [record.id,record.contractId,record.privateMaintenancePlanId,record.maintenancePlanId].some(id=>privatePlanReserved(rows,id))||rows.some(r=>key(record.id).startsWith("FIN-CTR-"+key(r.contractId)+"-"));
}
