// Server-side preparation only. No public link, persisted release, or OS is created here.
import {createHash} from "node:crypto";
import {budgetLinkPayload,budgetVersion,currentPublicBudget} from "./budget-link.ts";
import {budgetApprovalRequirement,validDiscountLimit} from "./budget-approval-risk.ts";
import {compareBudgetOptions,normalizeStoredBudgetOptions,optionTiers,type OptionDraft,type OptionTier} from "./budget-option-comparison.ts";
import {quoteMarginWarnings} from "./catalog-operational-costs.ts";
import type {CatalogMarginInput} from "./catalog-margin-audit.ts";

type Row=Record<string,unknown>;
type Catalog=readonly (CatalogMarginInput&{id:string})[];
type Company={id:string;name:string;phone?:string;cnpj?:string};
type Context={company:Company;budgets:readonly Row[];customers:readonly Row[];budgetId:string;today:string;catalog:Catalog;discountLimit:number};
const digest=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const cents=(value:number)=>Math.round(value*100);
const isoDay=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+"T00:00:00Z"))&&new Date(value+"T00:00:00Z").toISOString().slice(0,10)===value;

function prepareTier(row:Row,option:OptionDraft,context:Context){
 // Project only in memory. The original ordinary draft and its pending-options guard remain intact.
 const projection={...row,quoteOptionsDraft:null,purchaseItems:option.items,value:option.total,discount:option.discount,surcharge:option.surcharge,discountPercent:0};
 currentPublicBudget([projection],context.customers,context.budgetId,context.today);
 const lines=option.items.map(item=>({id:item.productId,quantity:item.quantity,unitPrice:item.unitValue,discountPercent:item.discountPercent}));
 const catalog=[...context.catalog];
 const margin=quoteMarginWarnings(lines,catalog,option.discount,option.surcharge);
 const risk=budgetApprovalRequirement(projection,catalog,context.discountLimit);
 const evidence=[...new Set(lines.map(line=>line.id??""))].sort().map(id=>[id,catalog.filter(item=>item.id===id).map(item=>[
  item.cost??null,item.costTaxPercent??null,item.costMarginPercent??null,item.costCardFeePercent??null,item.costExpensePercent??null,
  item.costLines?.map(line=>[line.id,line.category,line.quantity,line.unitCost])??null,
 ])]);
 const reviewFingerprint="multi-tier-risk-v1-"+digest([option.tier,budgetVersion(projection),context.discountLimit,evidence,risk.fingerprint,margin]);
 const publicQuote=budgetLinkPayload(projection,context.company,"");
 // Only public commercial terms, never cost lines, identifiers, margin or internal notes about alternatives.
 const visible={tier:option.tier,label:optionTiers.find(tier=>tier.id===option.tier)!.label,total:publicQuote.total,
  discount:publicQuote.discount??0,surcharge:publicQuote.surcharge??0,otherCharges:publicQuote.otherCharges??0,items:publicQuote.items};
 if(!visible.items.length||cents(visible.items.reduce((sum,item)=>sum+item.total,0)-visible.discount+visible.surcharge+visible.otherCharges)!==cents(visible.total))throw Error("A apresentação da alternativa não corresponde ao valor total. Confira a composição.");
 const status=risk.required?"manager-review":margin.unknown?"unknown-cost":"ready";
 const reason=risk.required?risk.reason:margin.unknown?"Há itens sem custo e margem comprovados.":null;
 return {option,visible,status,reason,reviewFingerprint,publicVersion:budgetVersion(projection)};
}

/** Recalculate from trusted tenant-scoped records on every call. A browser assertion, prior approval
 * of a single quote, or preselected recommendation is not evidence of release. */
export function prepareBudgetOptionsOffer(context:Context){
 if(!context.company.id.trim()||!context.company.name.trim()||!context.budgetId.trim()||!isoDay(context.today)||!validDiscountLimit(context.discountLimit))throw Error("Confira o contexto comercial para preparar as alternativas.");
 const matches=context.budgets.filter(row=>row.id===context.budgetId);
 if(matches.length!==1)throw Error("Orçamento não encontrado de forma única.");
 const row=matches[0];
 if(row.companyId!==undefined&&row.companyId!==context.company.id)throw Error("Orçamento pertence a outra empresa.");
 if(row.status!=="Em elaboração"||row.clientApproval||row.approvalRequired===true)throw Error("Prepare as alternativas em um novo rascunho sem aceite ou aprovação anterior.");
 const stored=normalizeStoredBudgetOptions(row.quoteOptionsDraft,row);
 if(!stored)throw Error("Salve as alternativas no rascunho.");
 const error=compareBudgetOptions(stored.options,stored.scope);if(error)throw Error(error);
 const tiers=optionTiers.flatMap(tier=>stored.options.filter(option=>option.tier===tier.id)).map(option=>prepareTier(row,option,context));
 const common={companyName:context.company.name.slice(0,120),companyPhone:context.company.phone,companyCnpj:context.company.cnpj,client:String(row.client||"Cliente").slice(0,160),reference:String(row.reference??"").slice(0,120),validUntil:String(row.endDate),paymentMethod:String(row.paymentMethod).slice(0,80),notes:String(row.notes??"").slice(0,1000)};
 const version="multi-v1-"+digest([context.company.id,context.budgetId,stored.scope,common,tiers.map(tier=>[tier.option.tier,tier.option.description,tier.option.fingerprint,tier.publicVersion,tier.visible,tier.reviewFingerprint])]);
 return {version,common,tiers,ready:tiers.every(tier=>tier.status==="ready")};
}

/** Build an eligible preview, not an authorization or release. Exception approval support must bind
 * to the offer version AND every tier's risk fingerprint before this path may be expanded. */
export function previewBudgetOptionsOffer(context:Context){
 const plan=prepareBudgetOptionsOffer(context);
 if(!plan.ready)throw Error("Confira a margem de todas as alternativas antes de liberar a proposta.");
 return {...plan.common,version:plan.version,options:plan.tiers.map(tier=>tier.visible)};
}

/** Resolve an explicit choice from current evidence; caller must still verify the server-authored
 * release and persist an authenticated, idempotent decision. No default choice or client price. */
export function resolveBudgetOptionChoice(context:Context,input:{version?:unknown;selectedTier?:unknown}):OptionDraft{
 const plan=prepareBudgetOptionsOffer(context);
 if(!plan.ready)throw Error("A proposta exige nova conferência de margem.");
 if(input.version!==plan.version)throw Error("A proposta mudou. Solicite a versão atualizada.");
 const tier=plan.tiers.find(row=>row.option.tier===input.selectedTier as OptionTier);
 if(!tier)throw Error("Escolha explicitamente uma das alternativas disponíveis.");
 return tier.option;
}
