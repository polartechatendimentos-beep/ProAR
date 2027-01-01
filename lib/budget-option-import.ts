import {budgetVersion} from "./budget-link.ts";
import {publicOptionView,type OptionPublicLink} from "./budget-option-public-link.ts";
import type {OptionRelease} from "./budget-option-release.ts";
import type {prepareBudgetOptionsOffer} from "./budget-option-offer.ts";
type Row=Record<string,unknown>;
type Plan=ReturnType<typeof prepareBudgetOptionsOffer>;
export type OptionImportProof={schema:1;offerVersion:string;releaseRevision:number;responseRevision:number;selectedTier:string;label:string;total:number;acceptedBy:string;acceptedAt:string;importedBy:string;importedAt:string;budgetVersion:string};
const normalized=(v:unknown):unknown=>Array.isArray(v)?v.map(normalized):v&&typeof v==="object"?Object.fromEntries(Object.entries(v).filter(([,value])=>value!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([key,value])=>[key,normalized(value)])):v;
export const sameOptionImport=(a:unknown,b:unknown)=>JSON.stringify(normalized(a))===JSON.stringify(normalized(b));
export function planOptionImport(input:{budget:Row;plan:Plan;release:OptionRelease|null;link:OptionPublicLink;actor:string;now:string;version:unknown;releaseRevision:unknown;responseRevision:unknown;confirmed:unknown}){
 const {budget,plan,release,link}=input;
 const view=publicOptionView(link,plan,release),decision=view.decision;
 if(budget.id!==link.budgetId||budget.companyId!==undefined&&budget.companyId!==link.companyId||budget.status!=="Em elaboração"||budget.clientApproval||budget.optionImportProof||!budget.quoteOptionsDraft||input.confirmed!==true||input.version!==link.version||input.releaseRevision!==link.releaseRevision||input.responseRevision!==link.revision||!input.actor.trim()||!Number.isFinite(Date.parse(input.now)))throw Error("Confira a resposta registrada e a versão antes da importação.");
 if(!decision||decision.decision!=="Aprovado")throw Error("Não há alternativa aprovada para importar.");
 const selected=plan.tiers.find(t=>t.option.tier===decision.selectedTier);
 if(!selected||selected.visible.total!==decision.total||selected.visible.label!==decision.label)throw Error("Escolha registrada exige revisão.");
 const next:Row={...budget,quoteOptionsDraft:null,purchaseItems:structuredClone(selected.option.items),value:selected.option.total,discount:selected.option.discount,surcharge:selected.option.surcharge,discountPercent:0,status:"Aprovado",changeReason:"Aceite de alternativa pelo link, conferido e importado"};
 const version=budgetVersion(next);
 if(version!==selected.publicVersion)throw Error("Composição divergente da proposta apresentada.");
 const proof:OptionImportProof={schema:1,offerVersion:link.version,releaseRevision:link.releaseRevision,responseRevision:link.revision,selectedTier:selected.option.tier,label:selected.visible.label,total:selected.visible.total,acceptedBy:decision.name,acceptedAt:decision.at,importedBy:input.actor,importedAt:input.now,budgetVersion:version};
 next.optionImportProof=proof;
 next.clientApproval={decision:"Aprovado",name:decision.name,at:decision.at,version};
 return next;
}
// Only the dedicated authenticated import endpoint provides the exact server-planned row.
// Generic state writes may preserve a receipt, but cannot fabricate, replace or discard it.
export function validateOptionImportTransition(before:Row|undefined,next:Row,authorized?:Row){
 if(!before?.optionImportProof&&!next.optionImportProof)return false;
 if(!before?.optionImportProof){
  if(!authorized||!sameOptionImport(authorized,next)||before?.status!=="Em elaboração"||!before.quoteOptionsDraft||next.status!=="Aprovado"||next.quoteOptionsDraft!==null)throw Error("Importe a resposta do cliente pela conferência do link.");
  return true;
 }
 if(!sameOptionImport(before.optionImportProof,next.optionImportProof)||!sameOptionImport(before.clientApproval,next.clientApproval)||budgetVersion(before)!==budgetVersion(next)||before.commercialPriceOwner!==next.commercialPriceOwner||next.quoteOptionsDraft!==null)throw Error("Preserve o aceite da alternativa. Crie outro orçamento para alterar condições.");
 if(!["Aprovado","Convertido em OS","Convertido em venda","Convertido em pedido","Convertido","Cancelado","Perdido"].includes(String(next.status)))throw Error("O histórico da alternativa aprovada deve ser preservado.");
 return false;
}
