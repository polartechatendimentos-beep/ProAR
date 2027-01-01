import {crmAcquisitionSources,unknownAcquisitionSource,type CrmAcquisitionSource} from "./crm-acquisition-source.ts";
type Row=Record<string,unknown>;
type State={customers?:Row[];serviceOrders?:Row[];moduleRecords?:Record<string,Row[]>;_revision?:unknown;_companyId?:unknown};
const id=(value:unknown):value is string=>typeof value==="string"&&/^[#a-z0-9][a-z0-9-]{0,95}$/i.test(value);
const hash=(value:unknown)=>typeof value==="string"&&/^[a-f0-9]{64}$/.test(value);
export const acquisitionEvidence=["Declaração do cliente","Registro comercial conferido","Documento de campanha conferido"] as const;
export type CrmAcquisitionReview={version:1;previous:"Sem registro"|"Não informada";source:Exclude<CrmAcquisitionSource,"Não informada">;evidence:typeof acquisitionEvidence[number];reason:string;reviewedBy:string;reviewedAt:string;operationId:string};
export function acquisitionReviewCandidate(state:State,quoteId:string){
 if(!Array.isArray(state.customers)||!Array.isArray(state.serviceOrders)||!state.moduleRecords||!Array.isArray(state.moduleRecords.Orçamentos)||state.moduleRecords.Vendas!==undefined&&!Array.isArray(state.moduleRecords.Vendas))return null;
 const quotes=state.moduleRecords?.Orçamentos??[],matches=quotes.filter(q=>q.id===quoteId),quote=matches[0];
 if(matches.length!==1||!quote||!id(quote.id)||!id(quote.customerId)||state.customers?.filter(c=>c.id===quote.customerId).length!==1||!hash(quote.crmLeadKey)||!hash(quote.crmContactKey)||quotes.filter(q=>q.crmLeadKey===quote.crmLeadKey).length!==1||typeof quote.crmSourceEventId!=="string"||!quote.crmSourceEventId.trim()||!["principal","2","3","4"].includes(String(quote.crmOriginChannel))||typeof quote.crmOriginAccount!=="string"||!/^[1-9]\d{9,14}$/.test(quote.crmOriginAccount)||typeof quote.crmOriginInstance!=="string"||!quote.crmOriginInstance.trim())return null;
 if(quote.crmAcquisitionReview!==undefined||quote.crmAcquisitionSource!==undefined&&quote.crmAcquisitionSource!==unknownAcquisitionSource)return null;
 if(!["Em elaboração","Rascunho","Enviado","Aguardando retorno","Em negociação","Aprovado"].includes(String(quote.status)))return null;
 if(quote.serviceOrderId||quote.convertedOrderId||quote.saleId||state.serviceOrders?.some(o=>o.sourceBudgetId===quote.id||o.budgetId===quote.id)||(state.moduleRecords?.Vendas??[]).some(s=>s.sourceBudgetId===quote.id||s.budgetId===quote.id))return null;
 const fingerprint=JSON.stringify([quote.id,quote.customerId,quote.crmLeadKey,quote.crmContactKey,quote.crmSourceEventId,quote.crmOriginChannel,quote.crmOriginAccount,quote.crmOriginInstance,quote.crmAcquisitionSource??null,quote.status,quote.createdAt??null,quote.date??null]);
 return {quote,customerId:quote.customerId,fingerprint};
}
export function prepareAcquisitionReview(state:State,quoteId:string,data:Row,actor:string,now:string,operationId:string){
 const candidate=acquisitionReviewCandidate(state,quoteId);
 if(typeof data.companyId!=="string"||!data.companyId||state._companyId!==undefined&&state._companyId!==data.companyId||!candidate||candidate.fingerprint!==data.expected||data.customerId!==candidate.customerId||!Number.isSafeInteger(data.stateRevision)||data.stateRevision!==state._revision)throw Error("Orçamento, origem ou revisão alterada. Atualize antes de conferir.");
 const source=crmAcquisitionSources.find(v=>v===data.source),evidence=acquisitionEvidence.find(v=>v===data.evidence);
 const reason=typeof data.reason==="string"?data.reason.trim():"";
 if(!source||!evidence||reason.length<12||reason.length>240||/[\r\n\u0000-\u001f]/.test(reason)||data.confirmed!==true||!actor||!Number.isFinite(Date.parse(now)))throw Error("Confirme a origem, evidência e justificativa gerencial.");
 const review:CrmAcquisitionReview={version:1,previous:candidate.quote.crmAcquisitionSource===undefined?"Sem registro":unknownAcquisitionSource,source,evidence,reason,reviewedBy:actor,reviewedAt:now,operationId};
 return {candidate,review};
}
