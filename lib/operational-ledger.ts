import {PRIVATE_PLAN_LIFECYCLE_MODULE,preparePrivatePlanLifecycleReview} from "./private-maintenance-lifecycle.ts";
import {PRIVATE_PLAN_ACTIVATION_MODULE,preparePrivatePlanGeneration,protectPrivateGeneration,confirmPrivateGeneration,type PrivateGeneration} from "./private-maintenance-generation.ts";
import {PRIVATE_PLAN_REVIEW_MODULE,preparePrivatePlanActivationReview} from "./private-maintenance-activation.ts";
import {PRIVATE_PLAN_MODULE,privatePlanPermissions,preparePrivatePlanDraft,privatePlanReserved,privatePlanLinkReserved} from "./private-maintenance-plan-draft.ts";
import {ACQUISITION_COST_MODULE,acquisitionCostPermissions,prepareAcquisitionCost} from "./crm-acquisition-cost.ts";
import {prepareAcquisitionReview} from "./crm-acquisition-review.ts";
import {validAcquisitionSource} from "./crm-acquisition-source.ts";
import {managerBillingPermissions,validateManagerBilling} from "./manager-os-billing.ts";
import {agendaEditHistory} from "./agenda-edit-history.ts";
import {fieldBillingInput,fieldBillingAmount,fieldBillingScope,fieldPaymentMethods} from "./field-billing.ts";
import {budgetVersion} from "./budget-link.ts";
import {isQuoteApproved} from "./operational-follow-through.ts";
import { closedThrough, isLockedDate, lockedFinancialChange, LOCK_MODULE } from "./financial-lock.ts";
import { previewRecurringBilling } from "./automation-recurring-billing-preview.ts";
import {financeCents} from "./automation-finance-overview.ts";
import {validServiceCompetencies} from "./field-service-competencies.ts";
import {bankEvidenceMatches,bankReference} from "./automation-bank-preview.ts";
import {PDV_SETTLEMENT_METHODS,isPdvTermTitle,openReceivableCents,validPdvDate,type Receivable} from "./pdv-receivables.ts";
import {normalizePdvPriceTable,validProductTablePrices} from "./pdv-price-tables.ts";
import { CUSTOMER_NAME_FIELDS, PRODUCT_TEXT_FIELDS, normalizeRegistration } from "./registration-uppercase.ts";
import { orderCreationIdentityProblem } from "./order-create-draft.ts";
import {PDV_CASH_TITLE_PREFIX,PDV_TERM_METHOD,PDV_TERM_TITLE_PREFIX,pdvTermSchedule,pdvTermsFrom,summarizePdvPayments} from "./pdv-payments.ts";
import { assertOrderScheduleChanges, OrderScheduleConflict, OrderScheduleAvailability } from "./order-schedule-validation.ts";
import {PROJECT_COST_MODULE,verifyProjectCostRevision} from "./project-cost-control.ts";
import {ORDER_COST_MODULE,verifyNewOrderCostEntry} from "./order-cost-entries.ts";
import {snapshotOrderCost} from "./order-cost-evidence.ts";
import {assertReturnLinks} from "./service-return-links.ts";
import {validateOptionImportTransition} from "./budget-option-import.ts";
import {hasPendingBudgetOptions,validateBudgetOptionsTransition} from "./budget-option-comparison.ts";
import {budgetApprovalRequirement,validBudgetConversionApproval,commercialDiscountLimit,validDiscountLimit} from "./budget-approval-risk.ts";
import {pdvMarginRequirement,pdvMarginReason,pdvMarginTerms} from "./pdv-margin-approval.ts";
import {COST_RATE_MODULE,validCostRate} from "./company-cost-rates.ts";
import { calculateCatalogPrice } from "./catalog-cost-engine.ts";
import { validateTracking, pipelineRecordId } from "./tender-pipeline.ts";
import { nextPmocDate, type PmocPlan } from "./technical-compliance.ts";
import {contractReviewError} from "./public-contract-monitor.ts";
import { validateProcurementData, priceComposition, qualificationReadiness, brazilDay } from "./procurement-readiness.ts";
import { prepareOrderSignatures, safeSignatureImage } from "./service-order-signatures.ts";
import { expandTechnicalSheet } from "./catalog-quantity-pricing.ts";
import { projectOrderStockReservations, newReservationShortfall } from "./order-stock-reservations.ts";
import {PDV_PRICE_PERMISSION,PdvDraftValidationError,PDV_REVIEW_STATUS,pdvDraftIdValid,pdvNeedsReview,validatePdvProposal,normalizePdvPriceOverrideReason} from "./pdv-offline.ts";
/* eslint-disable @typescript-eslint/no-explicit-any, @next/next/no-assign-module-variable */
// Dynamic records retain the fields of the historical ERP snapshots.
export type ErpRecord = Record<string, any>;
export type ErpState = ErpRecord & { customers?: ErpRecord[]; serviceOrders?: ErpRecord[]; moduleRecords?: Record<string, ErpRecord[]> };
export type Actor = { username: string; displayName?: string; can: (permission: string) => boolean };
export class OperationError extends Error {
  status: number;
  readonly code?: string;
  constructor(message: string, status = 422, code?: string) { super(message); this.status = status; this.code=code; }
}
const list = (value: any): ErpRecord[] => Array.isArray(value) ? value : [];
const normalize = (value: any) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
const digits = (value: any) => String(value ?? "").replace(/\D/g, "");
const canonical = (value: any): any => Array.isArray(value) ? value.map(canonical) : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().filter(key => value[key] !== undefined).map(key => [key, canonical(value[key])])) : value;
const same = (a: any, b: any) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
const id = (value: any) => String(value ?? "");
const stockLocationKey = (type: unknown, locationId: unknown, name: unknown) => `${String(type || "Estoque central")}::${String(locationId || name || "principal")}`;
function stockBalanceAtLocation(movements: ErpRecord[], productId: string, type: string, locationId = "", name = "") {
  const target=stockLocationKey(type,locationId,name);
  let total=0;
  for(const movement of movements.filter(item=>String(item.productId)===String(productId))){
    if(movement.kind==="Transferência" || movement.movementType==="Transferência"){
      const quantity=Number(movement.transferQuantity ?? movement.quantity ?? 0);
      if(stockLocationKey(movement.sourceType,movement.sourceId,movement.sourceName)===target) total-=quantity;
      if(stockLocationKey(movement.destinationType,movement.destinationId,movement.destinationName)===target) total+=quantity;
    } else if(movement.sourceType) {
      if(stockLocationKey(movement.sourceType,movement.sourceId,movement.sourceName)===target) total+=Number(movement.quantity || 0);
    } else if(stockLocationKey(movement.destinationType,movement.destinationId,movement.destinationName)===target) {
      total+=Number(movement.quantity || 0);
    }
  }
  return Math.round(total*1000)/1000;
}
export const cents = (value: any) => {
  const number = Number(value ?? 0);
  if (!Number.isFinite(number)) throw new OperationError("Valor numérico inválido.");
  return Math.round(number * 100);
};
const cash = (value: number) => value / 100;
const payable = (record: ErpRecord) => record.transactionType === "Pagar" || /pagar|compra|fornecedor/i.test(`${record.name} ${record.category}`);
const canceled = (record: ErpRecord) => /cancelad/i.test(record.status || "");
const permissionFor: Record<string, string> = {
  Financeiro: "financeiro.editar", "Contas financeiras": "financeiro.editar", [COST_RATE_MODULE]:"financeiro.editar", [ORDER_COST_MODULE]:"financeiro.editar", [PROJECT_COST_MODULE]:"financeiro.editar",
  Produtos: "estoque.editar", Estoque: "estoque.editar", Ferramentas: "estoque.editar", Compras: "compras.editar",
  Equipamentos: "equipamentos.editar", "Unidades e setores": "clientes.editar",
  "Acompanhamento de licitações": "licitacoes.editar", "Documentação / Habilitação": "licitacoes.editar", "Composições de licitação": "licitacoes.editar", Funcionários: "configuracoes.editar", Certames: "licitacoes.editar", Empenhos: "licitacoes.editar",
  Obras: "obras.editar", Orçamentos: "comercial.editar", Vendas: "comercial.editar", Serviços: "catalogo.editar", Fornecedores: "compras.editar", "Conciliações": "financeiro.conciliar", Lembretes: "os.editar", Aprovações: "aprovacoes.aprovar",
};
export const defaultFinancialAccounts = () => [
  { id: "BANK", name: "Conta bancária", type: "Banco", openingBalance: 0, status: "Ativo" },
  { id: "CASH", name: "Caixa", type: "Caixa", openingBalance: 0, status: "Ativo" },
  { id: "DIGITAL", name: "Conta digital", type: "Pix", openingBalance: 0, status: "Ativo" },
  { id: "CARD", name: "Cartão", type: "Cartão", openingBalance: 0, status: "Ativo" },
];
export function financialAccountBalance(accountId: string, ledger: ErpRecord[]) {
  return cash(ledger.filter(item => item.accountId === accountId).reduce((sum, item) => sum + cents(item.signedValue), 0));
}
function requireAction(actor: Actor, permission: string) {
  if (!actor.can(permission)) throw new OperationError(`Ação não autorizada: ${permission}.`, 403);
}
function assertAppendOnly(previous: ErpRecord[], next: ErpRecord[], label: string) {
  for (const old of previous) {
    const found = next.find(item => item.id === old.id);
    if (!found || !same(old, found)) throw new OperationError(`${label} é imutável. Registre um estorno ou movimento compensatório.`);
  }
  const keys = next.map(item => id(item.id));
  if (keys.some(key => !key) || new Set(keys).size !== keys.length) throw new OperationError(`${label}: identificador vazio ou duplicado.`);
}
function assertUnique(records: ErpRecord[], oldRecords: ErpRecord[], field: string, transform = normalize) {
  for (const record of records) {
    const old = oldRecords.find(item => item.id === record.id);
    const key = transform(record[field]);
    // Existing legacy collisions stay available, but cannot spread to new records.
    if (!key || (old && transform(old[field]) === key)) continue;
    if (records.some(item => item.id !== record.id && transform(item[field]) === key)) throw new OperationError(`${field} já cadastrado: ${record[field]}.`);
  }
}
function validateRecords(previous: ErpRecord[], next: ErpRecord[], module: string, actor: Actor) {
  const ids = next.map(item => id(item.id));
  if (ids.some(key => !key) || new Set(ids).size !== ids.length) throw new OperationError(`Identificador duplicado ou vazio em ${module}.`);
  for (const old of previous) {
    if (ids.includes(id(old.id))) continue;
    if (module === "Lembretes") requireAction(actor, "os.editar");
    else throw new OperationError(`Não exclua ${module}: ${old.id}. Inative ou cancele com motivo para preservar o histórico.`);
  }
  for (const record of next) {
    const old = previous.find(item => item.id === record.id);
    if (same(old, record)) continue;
    if (module === "Financeiro") {
      const addedSettlements = list(record.settlementHistory).filter(item => !list(old?.settlementHistory).some(before => before.id === item.id));
      const addedReversals = list(record.reversalHistory).filter(item => !list(old?.reversalHistory).some(before => before.id === item.id));
      if (addedSettlements.length) requireAction(actor, "financeiro.baixar");
      if (addedReversals.length) requireAction(actor, "financeiro.estornar");
      const omitSettlement = (item: ErpRecord = {}) => Object.fromEntries(Object.entries(item).filter(([key]) => !["settlementHistory", "reversalHistory", "settledValue", "settlementDate", "settlementMethod", "settlementAccount", "interestValue", "discountValue", "status", "changeReason"].includes(key)));
      if (!old || !same(omitSettlement(old), omitSettlement(record)) || (!addedSettlements.length && !addedReversals.length)) requireAction(actor, "financeiro.editar");
    } else requireAction(actor, permissionFor[module] || "configuracoes.editar");
    if (old && !/cancelad|inativ/i.test(old.status || "") && /cancelad|inativ/i.test(record.status || "") && !String(record.changeReason || record.cancellationReason || "").trim()) throw new OperationError("Informe o motivo do cancelamento ou inativação.");
  }
}
function sourceKey(record: ErpRecord) {
  if (record.sourceType === "PDV à vista" && record.saleId) return `R:sale-cash:${record.saleId}:1`;
  const origin = record.purchaseId ? `purchase:${record.purchaseId}` : record.serviceOrderId ? `os:${record.serviceOrderId}` : record.saleId ? `sale:${record.saleId}` : record.empenhoId ? `empenho:${record.empenhoId}` : record.sourceId ? `${record.sourceType || "source"}:${record.sourceId}` : "";
  return origin ? `${payable(record) ? "P" : "R"}:${origin}:${Number(record.installmentNumber || 1)}` : "";
}
function auditChanges(before: ErpRecord[], after: ErpRecord[], module: string, actor: Actor, now: string, audit: ErpRecord[]) {
  const previous = new Map(before.map(record => [record.id, record]));
  const current = new Map(after.map(record => [record.id, record]));
  for (const recordId of new Set([...previous.keys(), ...current.keys()])) {
    const old = previous.get(recordId);
    const record = current.get(recordId);
    if (same(old, record)) continue;
    const fields: ErpRecord = {};
    const auditValue = (value: unknown) => value && typeof value === "object"
      ? (Array.isArray(value) ? `${value.length} item(ns)` : "Dados estruturados")
      : value ?? null;
    for (const key of new Set([...Object.keys(old || {}), ...Object.keys(record || {})])) {
      if (/password|senha|token|secret|key|certificate|certificado|pfx|photo|image|signature|assinatura|hash/i.test(key)) continue;
      if (!same(old?.[key], record?.[key])) fields[key] = { before: auditValue(old?.[key]), after: auditValue(record?.[key]) };
    }
    audit.push({
      id: `AUD-${crypto.randomUUID()}`, module, recordId,
      action: !record ? "Exclusão" : old ? "Alteração" : "Criação",
      user: actor.username, displayName: actor.displayName || actor.username, createdAt: now,
      reason: record?.changeReason || record?.cancellationReason || "Operação registrada pelo servidor",
      changes: fields,
    });
  }
}

/** Validate a complete request against the persisted version, never trusting client totals or audit actors. */
export function prepareOperationalState(previous: ErpState | null, incoming: ErpState, actor: Actor, now = new Date().toISOString(), validatedPendingPdvId?:string,validatedManagerBilling?:{id:string;competenceDate:string;dueDate:string},validatedOptionImport?:ErpRecord,validatedPrivateGeneration?:PrivateGeneration): ErpState {
  if (!incoming || typeof incoming !== "object" || !Array.isArray(incoming.customers) || !Array.isArray(incoming.serviceOrders) || !incoming.moduleRecords || typeof incoming.moduleRecords !== "object" || Array.isArray(incoming.moduleRecords)) throw new OperationError("A base enviada está incompleta.");
  const old: ErpState = previous || { customers: [], serviceOrders: [], moduleRecords: {} };
  const next: ErpState = structuredClone(incoming);
  next._operations = structuredClone(old._operations || {});
  const oldModules = old.moduleRecords || {};
  const modules = next.moduleRecords!;
  for (const [module, records] of Object.entries(modules)) if (!Array.isArray(records)) throw new OperationError(`Lista inválida: ${module}.`);
  // Restrict normalization to new or actually edited text fields. Background stock
  // updates and writes to other modules must not turn into a catalog migration.
  const oldCustomerById = new Map(list(old.customers).map(row => [row.id, row]));
  next.customers = list(next.customers).map(row => normalizeRegistration(row, CUSTOMER_NAME_FIELDS, oldCustomerById.get(row.id)));
  if (modules.Produtos) {
    const oldProductById = new Map(list(oldModules.Produtos).map(row => [row.id, row]));
    modules.Produtos = list(modules.Produtos).map(row => normalizeRegistration(row, PRODUCT_TEXT_FIELDS, oldProductById.get(row.id)));
  }
  validateRecords(list(old.customers), list(next.customers), "Clientes", { ...actor, can: permission => actor.can(permission === "configuracoes.editar" ? "clientes.editar" : permission) });
  validateRecords(list(old.serviceOrders), list(next.serviceOrders), "OS", { ...actor, can: permission => actor.can(permission === "configuracoes.editar" ? "os.editar" : permission) });
  try{assertReturnLinks(list(old.serviceOrders),list(next.serviceOrders));}catch(error){throw new OperationError(error instanceof Error?error.message:"Vínculo de retorno inválido.",409);}
  const creationIdentityIssue=orderCreationIdentityProblem(list(old.serviceOrders),list(next.serviceOrders));
  if(creationIdentityIssue)throw new OperationError(creationIdentityIssue,409,"OS_CREATION_IDENTITY");
  const managed = new Set(["Razão financeiro", "Livro de estoque", "Auditoria operacional", ACQUISITION_COST_MODULE, PRIVATE_PLAN_MODULE, PRIVATE_PLAN_REVIEW_MODULE, PRIVATE_PLAN_ACTIVATION_MODULE, PRIVATE_PLAN_LIFECYCLE_MODULE]);
  if(Object.hasOwn(modules,ACQUISITION_COST_MODULE)&&!same(modules[ACQUISITION_COST_MODULE],oldModules[ACQUISITION_COST_MODULE]))throw new OperationError("Custos de aquisição são registrados exclusivamente pela conferência gerencial.");
  if(oldModules[ACQUISITION_COST_MODULE]!==undefined)modules[ACQUISITION_COST_MODULE]=structuredClone(oldModules[ACQUISITION_COST_MODULE]);
  if(Object.hasOwn(modules,PRIVATE_PLAN_MODULE)&&!same(modules[PRIVATE_PLAN_MODULE],oldModules[PRIVATE_PLAN_MODULE]))throw new OperationError("Planos privados são registrados exclusivamente pela revisão gerencial.");
  if(oldModules[PRIVATE_PLAN_MODULE]!==undefined)modules[PRIVATE_PLAN_MODULE]=structuredClone(oldModules[PRIVATE_PLAN_MODULE]);
  if(Object.hasOwn(modules,PRIVATE_PLAN_REVIEW_MODULE)&&!same(modules[PRIVATE_PLAN_REVIEW_MODULE],oldModules[PRIVATE_PLAN_REVIEW_MODULE]))throw new OperationError("Revisões de ativação são registradas exclusivamente pela conferência gerencial.");
  if(oldModules[PRIVATE_PLAN_REVIEW_MODULE]!==undefined)modules[PRIVATE_PLAN_REVIEW_MODULE]=structuredClone(oldModules[PRIVATE_PLAN_REVIEW_MODULE]);
  if(Object.hasOwn(modules,PRIVATE_PLAN_ACTIVATION_MODULE)&&!same(modules[PRIVATE_PLAN_ACTIVATION_MODULE],oldModules[PRIVATE_PLAN_ACTIVATION_MODULE]))throw new OperationError("Ativações são registradas exclusivamente pelo gestor.");
  if(oldModules[PRIVATE_PLAN_ACTIVATION_MODULE]!==undefined)modules[PRIVATE_PLAN_ACTIVATION_MODULE]=structuredClone(oldModules[PRIVATE_PLAN_ACTIVATION_MODULE]);
  if(Object.hasOwn(modules,PRIVATE_PLAN_LIFECYCLE_MODULE)&&!same(modules[PRIVATE_PLAN_LIFECYCLE_MODULE],oldModules[PRIVATE_PLAN_LIFECYCLE_MODULE]))throw new OperationError("Revisões de vigência são registradas exclusivamente pelo gestor.");
  if(oldModules[PRIVATE_PLAN_LIFECYCLE_MODULE]!==undefined)modules[PRIVATE_PLAN_LIFECYCLE_MODULE]=structuredClone(oldModules[PRIVATE_PLAN_LIFECYCLE_MODULE]);
  try{protectPrivateGeneration(old,next,validatedPrivateGeneration,now);}catch(error){throw new OperationError(error instanceof Error?error.message:"Vínculo do plano privado inválido.",409);}
  const privatePlans=list(oldModules[PRIVATE_PLAN_MODULE]);
  for(const row of list(modules.PMOC))if(privatePlanLinkReserved(privatePlans,row)&&!list(oldModules.PMOC).some(r=>r.id===row.id&&same(r,row)))throw new OperationError("Identificador reservado por rascunho de plano privado. Confira o plano antes de gerar vínculos.",409);
  for (const module of new Set([...Object.keys(oldModules), ...Object.keys(modules)])) {
    if (managed.has(module) || module === "Auditoria") continue;
    validateRecords(list(oldModules[module]), list(modules[module]), module, actor);
  }
  assertAppendOnly(list(oldModules[PROJECT_COST_MODULE]),list(modules[PROJECT_COST_MODULE]),"Controle financeiro de projetos");
  const priorProjectCosts=[...list(oldModules[PROJECT_COST_MODULE])];
  for(const entry of list(modules[PROJECT_COST_MODULE])){if(priorProjectCosts.some(row=>row.id===entry.id))continue;try{verifyProjectCostRevision(entry,priorProjectCosts,list(oldModules.Certames),new Date(now));if(entry.scope==="work")requireAction(actor,"obras.visualizar");if(entry.scope==="contract")requireAction(actor,"licitacoes.visualizar");}catch(error){if(error instanceof OperationError)throw error;throw new OperationError(error instanceof Error?error.message:"Controle financeiro inválido.",409);}priorProjectCosts.push(entry);}
  assertAppendOnly(list(oldModules[ORDER_COST_MODULE]),list(modules[ORDER_COST_MODULE]),"Apontamentos de custo OS");
  const priorCostEntries=[...list(oldModules[ORDER_COST_MODULE])];
  for(const entry of list(modules[ORDER_COST_MODULE])){if(priorCostEntries.some(row=>row.id===entry.id))continue;try{verifyNewOrderCostEntry(entry,priorCostEntries,list(old.serviceOrders));}catch(error){throw new OperationError(error instanceof Error?error.message:"Apontamento inválido.",409);}priorCostEntries.push(entry);}
  assertAppendOnly(list(oldModules[COST_RATE_MODULE]),list(modules[COST_RATE_MODULE]),"Referências de custo");
  for(const record of list(modules[COST_RATE_MODULE]))if(!list(oldModules[COST_RATE_MODULE]).some(row=>row.id===record.id)&&!validCostRate(record))throw new OperationError("Referência de custo inválida.");
  for (const module of ["Produtos","Serviços"]) for(const record of list(modules[module])) {
    const before=list(oldModules[module]).find(item=>item.id===record.id);
    const keys=["costLines","costTaxPercent","costMarginPercent","costCardFeePercent","costExpensePercent"];
    // The minimum percentage is management policy, not a per-quote override.
    if(!same(before?.costMarginPercent,record.costMarginPercent)&&(Number(before?.costMarginPercent)>0||Number(record.costMarginPercent)>0))requireAction(actor,"aprovacoes.aprovar");
    if(keys.every(key=>same(before?.[key],record[key]))||keys.every(key=>record[key]===undefined))continue;
    try {
      for(const key of keys.slice(1))if(record[key]!==undefined&&(!Number.isFinite(record[key])||record[key]<0||record[key]>=100))throw new Error("Percentual de custo inválido.");
      calculateCatalogPrice(record.costLines===undefined?[]:record.costLines,{taxPercent:record.costTaxPercent??0,marginPercent:record.costMarginPercent??0,cardFeePercent:record.costCardFeePercent??0,expensePercent:record.costExpensePercent??0});
    }catch(error){throw new OperationError(error instanceof Error?error.message:"Composição de custos inválida.");}
  }
  for (const record of list(modules["Documentação / Habilitação"])) {
    const before = list(oldModules["Documentação / Habilitação"]).find(item => item.id === record.id);
    if (same(before, record) || !record.procurement) continue;
    try { validateProcurementData(record.procurement); } catch (error) { throw new OperationError(error instanceof Error ? error.message : "Documento inválido."); }
  }
  for (const record of list(modules["Composições de licitação"])) {
    const before = list(oldModules["Composições de licitação"]).find(item => item.id === record.id);
    if (same(before, record)) continue;
    try { if (!record.pricing || priceComposition(record.pricing).direct <= 0) throw new Error("Informe os custos da composição."); } catch (error) { throw new OperationError(error instanceof Error ? error.message : "Composição inválida."); }
  }
  for (const record of list(modules.PMOC)) {
    const before = list(oldModules.PMOC).find(item => item.id === record.id);
    if (same(before, record) || (!record.startsAt && !record.lastServiceAt)) continue;
    if (!nextPmocDate(record as PmocPlan)) throw new OperationError("Revise a data e a periodicidade do plano PMOC.");
    if (record.lastServiceAt && (record.lastServiceAt > brazilDay(new Date(now)) || record.startsAt && record.lastServiceAt < record.startsAt)) throw new OperationError("A última manutenção deve estar entre o início do plano e hoje.");
  }
  for (const record of list(modules["Acompanhamento de licitações"])) {
    const before = list(oldModules["Acompanhamento de licitações"]).find(item=>item.id===record.id);
    if (same(before, record)) continue;
    if (before?.tracking?.tenderKey && before.tracking.tenderKey !== record.tracking?.tenderKey) throw new OperationError("A identidade do certame não pode ser alterada.");
    try { validateTracking(record.tracking,list(modules["Documentação / Habilitação"]).map(item=>({id:String(item.id),name:String(item.name),status:item.status,procurement:item.procurement})),brazilDay(new Date(now))); } catch (error) { throw new OperationError(error instanceof Error ? error.message : "Acompanhamento inválido."); }
    if(record.id !== pipelineRecordId(record.tracking.tenderKey) || list(modules["Acompanhamento de licitações"]).filter(other=>other.id===record.id).length!==1) throw new OperationError("Identificador duplicado ou inválido no acompanhamento.");
    if (list(modules["Acompanhamento de licitações"]).some(other=>other.id!==record.id && other.tracking?.tenderKey===record.tracking.tenderKey)) throw new OperationError("O edital já possui acompanhamento. Atualize o registro existente.");
  }
  for (const record of list(modules.Certames)) {
    const before = list(oldModules.Certames).find(item => item.id === record.id);
    if(["contractAdjustmentReviewDate","contractAdjustmentReference","date","endDate"].some(k=>!same(before?.[k],record[k]))){const error=contractReviewError(record);if(error)throw new OperationError(error,422);}
    if (before?.status === record.status || !["Participaremos", "Proposta enviada"].includes(record.status)) continue;
    const readiness = qualificationReadiness(list(modules["Documentação / Habilitação"]).map(item=>({id:String(item.id),name:String(item.name),status:item.status,procurement:item.procurement})), brazilDay(new Date(now)));
    if (!readiness.eligible) throw new OperationError(`Habilitação pendente: ${readiness.items.filter(item=>!item.eligible).map(item=>item.kind).join(", ")}.`);
  }
  assertUnique(list(next.customers), list(old.customers), "doc", digits);
  assertUnique(list(modules.Fornecedores), list(oldModules.Fornecedores), "doc", digits);
  assertUnique(list(modules.Produtos), list(oldModules.Produtos), "sku");
  assertUnique(list(modules.Produtos), list(oldModules.Produtos), "barcode");
  assertUnique(list(modules.Equipamentos), list(oldModules.Equipamentos), "serialNumber");
  for (const purchase of list(modules.Compras)) {
    const invoiceNumber=String(purchase.invoiceNumber||"").trim();
    if(!invoiceNumber) continue;
    const supplierIdentity=digits(purchase.supplierDoc)||normalize(purchase.client);
    const invoiceSeries=String(purchase.invoiceSeries||"").trim().toLocaleLowerCase("pt-BR");
    const before=list(oldModules.Compras).find(item=>item.id===purchase.id);
    const beforeIdentity=digits(before?.supplierDoc)||normalize(before?.client);
    const unchanged=before&&String(before.invoiceNumber||"").trim()===invoiceNumber&&(digits(before.supplierDoc)||beforeIdentity)===supplierIdentity&&String(before.invoiceSeries||"").trim().toLocaleLowerCase("pt-BR")===invoiceSeries;
    if(unchanged) continue;
    const duplicate=list(modules.Compras).find(item=>item.id!==purchase.id&&String(item.invoiceNumber||"").trim().toLocaleLowerCase("pt-BR")===invoiceNumber.toLocaleLowerCase("pt-BR")&&(digits(item.supplierDoc)||normalize(item.client))===supplierIdentity&&String(item.invoiceSeries||"").trim().toLocaleLowerCase("pt-BR")===invoiceSeries);
    if(duplicate) throw new OperationError(`NF-e ${invoiceNumber}${invoiceSeries?` série ${invoiceSeries}`:""} deste fornecedor já está cadastrada na compra ${duplicate.id}.`);
  }
  for(const employee of list(modules.Funcionários)) {
    const before=list(oldModules.Funcionários).find(item=>item.id===employee.id);
    if(!same(employee.employeeDiscountLimitPercent,before?.employeeDiscountLimitPercent)){requireAction(actor,"configuracoes.usuarios");requireAction(actor,"aprovacoes.aprovar");if(employee.employeeDiscountLimitPercent!==undefined&&!validDiscountLimit(employee.employeeDiscountLimitPercent))throw new OperationError("Alçada de desconto inválida. Informe percentual de 0 a 100 com até duas casas decimais.");}
    if(employee.employeeJobTitle!==before?.employeeJobTitle&&employee.employeeJobTitle!==undefined){
      if(typeof employee.employeeJobTitle!=="string"||employee.employeeJobTitle.length>70||/[\r\n*\u0000-\u001f]/.test(employee.employeeJobTitle))throw new OperationError("Cargo inválido. Informe o nome da função em até 70 caracteres.");
      employee.employeeJobTitle=employee.employeeJobTitle.trim();
    }
    if(before && (!same(employee.employeePermissions,before.employeePermissions)||employee.employeeRole!==before.employeeRole||employee.accessProfile!==before.accessProfile))requireAction(actor,"configuracoes.usuarios");
    if(!same(employee.serviceCompetencies,before?.serviceCompetencies)){
      requireAction(actor,"configuracoes.editar");
      if(employee.serviceCompetencies!==undefined&&!validServiceCompetencies(employee.serviceCompetencies))throw new OperationError("Competências de serviço inválidas. Selecione os tipos cadastrados, sem duplicidade.");
    }
    const loginChanged=String(employee.employeeUsername||"")!==String(before?.employeeUsername||"")||String(employee.employeePasswordHash||"")!==String(before?.employeePasswordHash||"");
    if(loginChanged){
      requireAction(actor,"configuracoes.usuarios");
      const username=String(employee.employeeUsername||"").trim().toLocaleLowerCase("pt-BR");
      if(!/^[a-z0-9._@+-]{3,120}$/.test(username))throw new OperationError("Usuário de login inválido: use de 3 a 120 caracteres sem espaços.");
      if(list(modules.Funcionários).some(other=>other.id!==employee.id&&String(other.employeeUsername||"").trim().toLocaleLowerCase("pt-BR")===username))throw new OperationError("Este usuário já pertence a outro funcionário.");
      employee.employeeUsername=username;
    }
    if(employee.employeeSignature!==before?.employeeSignature){
      if(employee.employeeSignature && !safeSignatureImage(employee.employeeSignature))throw new OperationError("Assinatura padrão inválida. Use uma imagem PNG, JPEG ou WebP de até 250 KB.");
      employee.employeeSignatureUpdatedAt=now;employee.employeeSignatureUpdatedBy=actor.username;
    } else {
      employee.employeeSignatureUpdatedAt=before?.employeeSignatureUpdatedAt;
      employee.employeeSignatureUpdatedBy=before?.employeeSignatureUpdatedBy;
    }
  }
  // OS criada pelo celular ou importada pode trazer só o nome do cliente. Quando existe exatamente um
  // cliente com esse nome (nome, razão social ou fantasia), o vínculo estável é gravado; com homônimos,
  // nada é alterado e a Integridade continua apontando para conferência humana.
  {
    const normalizeName=(value:unknown)=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").replace(/\s+/g," ").trim();
    const customers=list(next.customers);
    for(const order of list(next.serviceOrders)){
      if(order.customerId&&customers.some(customer=>customer.id===order.customerId))continue;
      const name=normalizeName(order.client);
      if(!name)continue;
      const matches=customers.filter(customer=>[customer.name,customer.legalName,customer.tradeName].some(value=>normalizeName(value)===name));
      if(matches.length===1){order.customerId=matches[0].id;order.customerLinkedAt=now;order.customerLinkSource="Nome único no cadastro";}
    }
  }
  next.serviceOrders=list(next.serviceOrders).map(order=>prepareOrderSignatures(list(old.serviceOrders).find(item=>item.id===order.id),order,list(modules.Funcionários),now));
  const financial = list(modules.Financeiro);
  modules.Financeiro = financial;
  const approvals = structuredClone(list(modules["Aprovações"]));
  modules["Aprovações"] = approvals;
  const ensureApproval = (sourceModule:string, source:ErpRecord, reason:string, value:number, controlFingerprint:string) => {
    const existing=approvals.find(item=>item.sourceModule===sourceModule && item.sourceId===source.id && item.controlFingerprint===controlFingerprint && !/Rejeitado|Cancelado/i.test(item.status||""));
    if(existing){ source.approvalRequired=true; source.approvalStatus=existing.status; return existing; }
    const approval={ id:`APR-${sourceModule.replace(/\W/g,"").toUpperCase()}-${source.id}-${crypto.randomUUID().slice(0,8)}`, name:`Aprovação • ${source.name || source.id}`, sourceModule, sourceId:source.id, client:source.client, value, reason, controlFingerprint, status:"Pendente", requestedAt:now, requestedBy:actor.username, createdAt:now };
    approvals.push(approval); source.approvalRequired=true; source.approvalStatus="Pendente"; return approval;
  };
  for(const purchase of list(modules.Compras)){
    const before=list(oldModules.Compras).find(item=>item.id===purchase.id);
    const value=Number(purchase.value||0);
    if(!same(before,purchase) && value>=5000) {
      ensureApproval("Compras",purchase,"Compra acima da alçada automática de R$ 5.000,00.",value,`purchase-value:${value.toFixed(2)}`);
    } else if(value<5000 && purchase.approvalRequired) {
      purchase.approvalRequired=false;
      purchase.approvalStatus="Dispensado";
      purchase.approvalDecidedAt=now;
      purchase.approvalDecidedBy="sistema";
      purchase.approvalDecisionReason="Valor atualizado abaixo da alçada automática de R$ 5.000,00.";
      for(const approval of approvals.filter(item=>item.sourceModule==="Compras" && item.sourceId===purchase.id && item.status==="Pendente")){
        approval.status="Cancelado";
        approval.decidedAt=now;
        approval.decidedBy="sistema";
        approval.decisionReason="Solicitação cancelada automaticamente: valor atualizado abaixo da alçada.";
      }
    }
  }
  const pricingCatalog=[...list(modules.Produtos),...list(modules.Serviços)].map(item=>({...item,id:String(item.id)}));
  const oldPricingCatalog=[...list(oldModules.Produtos),...list(oldModules.Serviços)].map(item=>({...item,id:String(item.id)}));
  // Source of acquisition is frozen when a CRM quote is created. Neither
  // a later edit to the conversation nor a sale/OS form may rewrite history.
  const attributionLists=[
    {before:list(oldModules.Orçamentos),after:list(modules.Orçamentos),quotes:true},
    {before:list(old.serviceOrders),after:list(next.serviceOrders),quotes:false},
    {before:list(oldModules.Vendas),after:list(modules.Vendas),quotes:false},
  ];
  for(const {before,after,quotes} of attributionLists){
    const priorById=new Map(before.map(row=>[row.id,row]));
    if(quotes)for(const prior of before.filter(row=>row.crmAcquisitionReview!==undefined))if(after.filter(row=>row.id===prior.id).length!==1)throw new OperationError("Preserve o histórico da revisão comercial; cancele em vez de excluir.",409);
    for(const row of after){
      const prior=priorById.get(row.id);
      if(prior){
        if(!same(row.crmAcquisitionReview,prior.crmAcquisitionReview)){
          if(row.crmAcquisitionReview===undefined&&prior.crmAcquisitionReview!==undefined)row.crmAcquisitionReview=prior.crmAcquisitionReview;
          else throw new OperationError("A conferência gerencial da origem não pode ser alterada.",409);
        }
        if(!same(row.crmAcquisitionSource,prior.crmAcquisitionSource)){
          if(row.crmAcquisitionSource===undefined&&prior.crmAcquisitionSource!==undefined)row.crmAcquisitionSource=prior.crmAcquisitionSource;
          else throw new OperationError("A origem comercial histórica não pode ser alterada.",409);
        }
        if(prior.crmAcquisitionSource!==undefined&&!same(row.sourceBudgetId,prior.sourceBudgetId))throw new OperationError("Preserve o orçamento de origem da venda ou OS.",409);
      }else{
        if(row.crmAcquisitionReview!==undefined){
          const source=list(oldModules.Orçamentos).find(q=>q.id===row.sourceBudgetId);
          if(quotes||!source||!same(row.crmAcquisitionReview,source.crmAcquisitionReview)||row.crmAcquisitionSource!==source.crmAcquisitionSource)throw new OperationError("Use a conferência gerencial para revisar a origem desconhecida.",409);
          // A sale form may copy all quote fields; only the source itself inherits.
          delete row.crmAcquisitionReview;
        }
        if(row.crmAcquisitionSource===undefined)continue;
        if(!validAcquisitionSource(row.crmAcquisitionSource))throw new OperationError("Origem comercial inválida.",409);
        if(quotes){
          if(typeof row.crmLeadKey!=="string"||!/^([0-9a-f]{64})$/.test(row.crmLeadKey)||typeof row.crmSourceEventId!=="string"||!row.crmSourceEventId.trim())throw new OperationError("Origem comercial sem vínculo CRM.",409);
        }else if(!row.sourceBudgetId)throw new OperationError("Origem comercial sem orçamento vinculado.",409);
      }
    }
  }
  // Convert only a previously persisted quote whose required approval was actually granted.
  const oldConversions=[...list(old.serviceOrders),...list(oldModules.Vendas)];
  const convertedNow=[...list(next.serviceOrders).filter(row=>!list(old.serviceOrders).some(prior=>prior.id===row.id)),...list(modules.Vendas).filter(row=>!list(oldModules.Vendas).some(prior=>prior.id===row.id))].filter(row=>row.sourceBudgetId);
  const convertedIds=new Set<string>();
  for(const row of convertedNow){
    const sourceId=String(row.sourceBudgetId);
    if(convertedIds.has(sourceId)||oldConversions.some(prior=>prior.sourceBudgetId===sourceId))throw new OperationError("Orçamento já convertido.",409);
    convertedIds.add(sourceId);
    const source=list(oldModules.Orçamentos).find(item=>item.id===sourceId);
    const nextSource=list(modules.Orçamentos).find(item=>item.id===sourceId);
    if(!source||!nextSource||hasPendingBudgetOptions(source)||hasPendingBudgetOptions(nextSource)||/convertid|cancelad/i.test(String(source.status||"")))throw new OperationError("Orçamento de origem indisponível.",409);
    if(source.crmAcquisitionSource!==undefined){
      if(!validAcquisitionSource(source.crmAcquisitionSource)||row.customerId!==source.customerId||row.crmAcquisitionSource!==undefined&&row.crmAcquisitionSource!==source.crmAcquisitionSource)throw new OperationError("A origem comercial deve corresponder ao orçamento.",409);
      row.crmAcquisitionSource=source.crmAcquisitionSource;
    }else if(row.crmAcquisitionSource!==undefined)throw new OperationError("O orçamento de origem não possui atribuição comercial.",409);
    if(["purchaseItems","value","discount","discountPercent","surcharge"].some(key=>!same(source[key],nextSource[key])))throw new OperationError("Salve e aprove as novas condições antes de converter.",409);
    // An OS derived from a budget requires explicit customer acceptance;
    // managerial authorization of price alone is not an acceptance.
    const isOrder=list(next.serviceOrders).some(order=>order===row);
    if(isOrder){
      if(!isQuoteApproved(source))throw new OperationError("Registre o aceite do cliente e a aprovação gerencial (quando exigida) antes de converter em OS.",409);
      if(typeof source.customerId!=="string"||!source.customerId||row.customerId!==source.customerId||list(old.customers).filter(customer=>customer.id===source.customerId).length!==1)throw new OperationError("O cliente da OS deve corresponder exatamente ao cadastro do orçamento.",409);
      if(budgetVersion(source)!==budgetVersion(nextSource))throw new OperationError("O orçamento mudou. Confirme novamente o aceite.",409);
      if(source.clientApproval&&(source.clientApproval.decision!=="Aprovado"||source.clientApproval.version!==budgetVersion(source)))throw new OperationError("O aceite do link pertence a outra versão do orçamento. Solicite nova confirmação.",409);
    }
    if(!Number.isFinite(Number(source.value))||!Number.isFinite(Number(row.total??row.value))||Math.abs(Number(source.value)-Number(row.total??row.value))>0.005)throw new OperationError("Valor da conversão diverge do orçamento aprovado.",409);
    if(!validBudgetConversionApproval(source,pricingCatalog,list(oldModules["Aprovações"]),commercialDiscountLimit(list(oldModules.Funcionários),source.commercialPriceOwner)))throw new OperationError("Este orçamento depende de aprovação gerencial válida antes da conversão.",409);
  }
  for(const prior of list(oldModules.Orçamentos).filter(row=>row.optionImportProof))if(list(modules.Orçamentos).filter(row=>row.id===prior.id).length!==1)throw new OperationError("Preserve o histórico do aceite da alternativa.",409);
  for(const budget of list(modules.Orçamentos)){
    const before=list(oldModules.Orçamentos).find(item=>item.id===budget.id);
    let imported=false;
    if(!same(before,budget)){try{imported=validateOptionImportTransition(before,budget,validatedOptionImport);if(!imported)validateBudgetOptionsTransition(before,budget);}catch(error){throw new OperationError(error instanceof Error?error.message:"Alternativas inválidas.",409);}}
    const priceChanged=!before||["purchaseItems","value","discount","discountPercent","surcharge"].some(key=>!same(before[key],budget[key]));
    // Ownership of pricing is supplied by the authenticated actor, never a browser field.
    if(priceChanged&&!imported)budget.commercialPriceOwner=actor.username;else if(before?.commercialPriceOwner!==undefined)budget.commercialPriceOwner=before.commercialPriceOwner;else delete budget.commercialPriceOwner;
    const limit=commercialDiscountLimit(list(oldModules.Funcionários),budget.commercialPriceOwner),risk=budgetApprovalRequirement(budget,pricingCatalog,limit),changed=!same(before,budget);
    const beforeRisk=before?budgetApprovalRequirement(before,oldPricingCatalog,commercialDiscountLimit(list(oldModules.Funcionários),before.commercialPriceOwner)):null;
    const policyChanged=Boolean(beforeRisk&&beforeRisk.fingerprint!==risk.fingerprint);
    const activeQuote=!canceled(budget)&&!/convertid|perdid/i.test(String(budget.status||""));
    if((changed||policyChanged) && risk.required && activeQuote) {
      const approval=ensureApproval("Orçamentos",budget,risk.reason,Number(budget.value||0),risk.fingerprint);
      for(const pending of approvals.filter(item=>item.sourceModule==="Orçamentos"&&item.sourceId===budget.id&&item.status==="Pendente"&&item.id!==approval.id)){pending.status="Cancelado";pending.decidedAt=now;pending.decidedBy="sistema";pending.decisionReason="Substituída por análise atual de rentabilidade ou desconto.";}
    } else if(!risk.required && budget.approvalRequired) {
      budget.approvalRequired=false;
      budget.approvalStatus="Dispensado";
      budget.approvalDecidedAt=now;
      budget.approvalDecidedBy="sistema";
      budget.approvalDecisionReason="Desconto e preço dentro da alçada automática.";
      for(const approval of approvals.filter(item=>item.sourceModule==="Orçamentos" && item.sourceId===budget.id && item.status==="Pendente")){
        approval.status="Cancelado";
        approval.decidedAt=now;
        approval.decidedBy="sistema";
        approval.decisionReason="Solicitação cancelada automaticamente: valores atualizados dentro da alçada.";
      }
    }
  }
  // Derived titles use stable origin IDs. They are created once, even after reopening
  // an OS or receiving a second delivery of the same purchase.
  for (const purchase of list(modules.Compras)) {
    const before = list(oldModules.Compras).find(item => item.id === purchase.id);
    const receiving = list(purchase.receiptHistory).length > list(before?.receiptHistory).length || (purchase.status === "Recebida" && before?.status !== "Recebida");
    // Compras parceladas podem já ter títulos FIN-<compra>-NN criados no cadastro.
    // Qualquer título com purchaseId desta compra significa que a obrigação financeira
    // já foi materializada; o recebimento físico não pode criar outro título integral.
    if (receiving && !financial.some(item => item.purchaseId === purchase.id)) financial.push({ id: `FIN-${purchase.id}`, name: `Conta a pagar • ${purchase.name}`, client: purchase.client, purchaseId: purchase.id, transactionType: "Pagar", status: "Em aberto", value: Number(purchase.value || 0), date: purchase.firstDueDate || now.slice(0, 10), createdAt: now });
  }
  // Item 244: o período fechado não aceita lançamento novo, alteração de valor/datas nem baixa com data nele.
  {
    const closed = closedThrough(old.moduleRecords as never);
    const problem = lockedFinancialChange(list(old.moduleRecords?.Financeiro), list(next.moduleRecords?.Financeiro), closed);
    if (problem) throw new OperationError(problem);
    const viaCommand = (next as { _periodCloseCommand?: boolean })._periodCloseCommand === true;
    delete (next as { _periodCloseCommand?: boolean })._periodCloseCommand;
    if (!viaCommand && JSON.stringify(next.moduleRecords?.[LOCK_MODULE] ?? null) !== JSON.stringify(old.moduleRecords?.[LOCK_MODULE] ?? null)) throw new OperationError("O fechamento do financeiro só muda pela ação Fechar/Reabrir período.");
  }
  for (const order of list(next.serviceOrders)) {
    const before = list(old.serviceOrders).find(item => item.id === order.id);
    // The initial cost reference is server-derived and frozen. Never backfill an old order using today’s prices.
    if(before){if(before.plannedCostSnapshot!==undefined)order.plannedCostSnapshot=before.plannedCostSnapshot;else delete order.plannedCostSnapshot;}else{const estimate=snapshotOrderCost(order,[...list(modules.Produtos).map(row=>({...row,kind:"Produto"})),...list(modules.Serviços).map(row=>({...row,kind:"Serviço"}))],now);if(estimate)order.plannedCostSnapshot=estimate;else delete order.plannedCostSnapshot;}
    // Item 126: o servidor conta cada reagendamento (troca de data de OS em aberto) e guarda de/para, quando e o motivo.
    if (before) {
      const agendaHistory=agendaEditHistory(before,order,now,actor.displayName||actor.username);
      if(agendaHistory.length)order.agendaEditHistory=agendaHistory;else delete order.agendaEditHistory;
      const history = Array.isArray(before.rescheduleHistory) ? before.rescheduleHistory as ErpRecord[] : [];
      const moved = /^\d{4}-\d{2}-\d{2}$/.test(String(before.date || "")) && /^\d{4}-\d{2}-\d{2}$/.test(String(order.date || "")) && before.date !== order.date && !/conclu|cancel/i.test(String(before.status || ""));
      order.rescheduleHistory = moved ? [...history, { from: before.date, to: order.date, at: now, by: actor.displayName || actor.username, reason: String(order.changeReason || "").slice(0, 200) }].slice(-20) : history;
      order.rescheduleCount = (Number(before.rescheduleCount) || 0) + (moved ? 1 : 0);
      if (!order.rescheduleHistory.length) delete order.rescheduleHistory;
      if (!order.rescheduleCount) delete order.rescheduleCount;
    } else delete order.agendaEditHistory;
    const concluded=/conclu[ií]da/i.test(order.status||""),priorConcluded=/conclu[ií]da/i.test(before?.status||"");
    const priorBilling=before?.fieldBilling;
    if(!same(priorBilling,order.fieldBilling)){
      if(!concluded||!order.fieldBilling)throw new OperationError("A conferência financeira só muda na conclusão ou em revisão autorizada.");
      if(priorConcluded||priorBilling)requireAction(actor,"aprovacoes.aprovar");
      if(priorConcluded&&order.fieldBilling.mode==="confirmed"){requireAction(actor,"financeiro.visualizar");requireAction(actor,"financeiro.editar");}
      try{
        const reported=fieldBillingInput(order.fieldBilling.mode==="confirmed"?{mode:"confirmed",amount:order.fieldBilling.amount,method:order.fieldBilling.method}:{mode:order.fieldBilling.mode},order);
        if(reported.mode==="confirmed"){
          if(fieldBillingAmount(order.total)!==reported.amount)throw Error("O valor confirmado difere do total da OS.");
          const priorAmount=fieldBillingAmount(before?.total);
          if(priorAmount!==null&&priorAmount!==reported.amount)requireAction(actor,"aprovacoes.aprovar");
          order.paymentMethod=reported.method;
        }
        order.fieldBilling={...reported,recordedBy:actor.username,recordedAt:now};
      }catch(error){if(error instanceof OperationError)throw error;throw new OperationError(error instanceof Error?error.message:"Conferência financeira inválida.");}
    }
    const oldExplicit=fieldBillingAmount(before?.total)||fieldBillingAmount(before?.nfseValue);
    const explicit=fieldBillingAmount(order.total)||fieldBillingAmount(order.nfseValue);
    if(concluded&&order.fieldBilling?.mode==="confirmed"&&explicit!==order.fieldBilling.amount)throw new OperationError("O valor acordado mudou. Confirme a nova condição financeira com o gestor.",409,"OS_BILLING_REVIEW_REQUIRED");
    // A manager may resolve a pending field report by recording a different
    // explicit amount. Unchanged historic totals are never backfilled.
    if(concluded&&priorConcluded&&priorBilling?.mode==="review"&&order.fieldBilling?.mode==="review"&&explicit!==null&&explicit!==oldExplicit){
      requireAction(actor,"aprovacoes.aprovar");requireAction(actor,"financeiro.visualizar");requireAction(actor,"financeiro.editar");
      const method=fieldPaymentMethods.includes(order.paymentMethod)?order.paymentMethod:"A definir";
      order.fieldBilling={mode:"confirmed",amount:explicit,method,recordedBy:actor.username,recordedAt:now};
    }
    const waiting=order.fieldBilling?.mode==="review";
    const direct=fieldBillingScope(order)==="direct";
    const priceConflict=fieldBillingAmount(order.total)!==null&&fieldBillingAmount(order.nfseValue)!==null&&fieldBillingAmount(order.total)!==fieldBillingAmount(order.nfseValue);
    const approvedValue=direct&&!waiting&&!priceConflict?explicit:null;
    const managerConfirmed=validatedManagerBilling?.id===order.id&&order.fieldBilling?.mode==="confirmed";
    const confirmedNow=concluded&&(!priorConcluded||explicit!==oldExplicit||priorBilling?.mode==="review"&&order.fieldBilling?.mode==="confirmed"||managerConfirmed);
    const valueSource=order.fieldBilling?.mode==="confirmed"?"Valor acordado na OS":"Total da OS";
    // No catalog-derived or zero-value receivable. The price must be entered
    // explicitly, and only the transition or subsequent correction can post.
    if(confirmedNow&&approvedValue!==null){
      const titles=financial.filter(item=>item.serviceOrderId===order.id);
      if(!titles.length){
        financial.push({id:`FIN-OS-${order.id}`,name:`Conta a receber • ${order.id}`,client:order.client,customerId:order.customerId,serviceOrderId:order.id,transactionType:"Receber",status:"Em aberto",value:approvedValue,date:new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(now)),createdAt:now,valueSyncSource:valueSource,...(managerConfirmed?{date:validatedManagerBilling!.dueDate,dueDate:validatedManagerBilling!.dueDate,competenceDate:validatedManagerBilling!.competenceDate}:{}),...(order.fieldBilling?.mode==="confirmed"?{paymentMethodExpected:order.fieldBilling.method}:{})});
      }else if(titles.length===1){
        const receivable=titles[0];
        if(receivable.transactionType==="Receber"&&String(receivable.id).startsWith("FIN-OS-")&&!list(receivable.settlementHistory).length&&cents(receivable.settledValue)===0&&!/cancelad|recebid/i.test(receivable.status||"")&&cents(receivable.value)!==cents(approvedValue)){
          receivable.value=approvedValue;receivable.valueSyncedAt=now;receivable.valueSyncSource=valueSource;
        }
      }
      const linked=financial.filter(item=>item.serviceOrderId===order.id&&item.transactionType==="Receber"&&!/cancelad/i.test(item.status||""));
      const reconciled=linked.length===1&&cents(linked[0].value)===cents(approvedValue);
      const fiscalQueue=modules["Central Fiscal"] ||= [];
      const existingDocument=Boolean(order.nfseNumber||order.nfseVerificationCode||/autorizad|emitid|transmitind|processand/i.test(String(order.nfseStatus||""))||[...list(modules["Documentos Fiscais"]),...list(modules["Notas Fiscais"])].some(item=>item.serviceOrderId===order.id));
      if(reconciled&&!existingDocument&&!fiscalQueue.some(item=>item.serviceOrderId===order.id))fiscalQueue.push({id:`FISC-OS-${order.id}`,name:`Preparar documento fiscal • ${order.id}`,client:order.client,serviceOrderId:order.id,status:"Pendente",category:"NFS-e",value:approvedValue,valueSource,createdAt:now,automation:"OS concluída → preparar fiscal"});
    }
    if(concluded&&!priorConcluded){
      const reminders = modules.Lembretes ||= [];
      const reminderDate = String(order.reminderDate || order.nextMaintenanceDate || "").slice(0,10);
      if (reminderDate && !reminders.some(item=>item.serviceOrderId===order.id && item.date===reminderDate)) reminders.push({ id:`REM-OS-${order.id}-${reminderDate}`, name:`Retorno preventivo • ${order.client}`, client:order.client, serviceOrderId:order.id, status:"Pendente", date:reminderDate, description:order.reminderMessage || "Entrar em contato para manutenção preventiva / pós-venda.", createdAt:now, automation:"OS concluída → lembrete futuro" });
    }
  }
  // Receivable installments belong to each confirmed term sale and are derived here
  // in the same transaction as stock and never carries a cash settlement.
  const termOrigin = "PDV a prazo";
  const termTitles = (rows: ErpRecord[]) => rows.filter(row=>row.sourceType===termOrigin || String(row.id).startsWith(PDV_TERM_TITLE_PREFIX));
  const previousTitles = termTitles(list(oldModules.Financeiro));
  const sales = list(modules.Vendas);
  for (const title of termTitles(financial)) {
    const oldTitle = previousTitles.find(row=>row.id===title.id);
    if (!oldTitle || ["saleId","sourceType","name","category","client","customerId","transactionType","value","date","dueDate","competenceDate","purchaseId","serviceOrderId","empenhoId","installmentNumber","installmentCount"].some(key=>!same(oldTitle[key],title[key]))) {
      throw new OperationError("O título a prazo é gerado pela venda. Cancele e refaça a venda para alterar seus dados.");
    }
    const sale = sales.find(row=>row.id===title.saleId);
    if (!sale || (canceled(title)&&!canceled(sale))) throw new OperationError("Cancele a venda no PDV para cancelar a conta a receber vinculada.");
    if (canceled(oldTitle)&&!canceled(title)) throw new OperationError("Conta a receber de venda cancelada não pode ser reaberta.");
  }
  for (const sale of sales) {
    const previousSale = list(oldModules.Vendas).find(row=>row.id===sale.id);
    const titles = previousTitles.filter(row=>row.saleId===sale.id);
    if (titles.length) {
      if (sale.pdvTermStartDate !== previousSale?.pdvTermStartDate || !same(sale.pdvTerms,previousSale?.pdvTerms) || sale.customerId !== titles[0].customerId || cents(sale.value) !== cents(previousSale?.value) || !same(sale.pdvPayments,previousSale?.pdvPayments) || sale.paymentMethod!==previousSale?.paymentMethod) throw new OperationError("Parcelas, vencimentos, cliente e valores da venda a prazo não podem ser alterados. Cancele e refaça o pedido.");
      if (canceled(previousSale || {}) && !canceled(sale)) throw new OperationError("Venda a prazo cancelada não pode ser reaberta. Crie uma nova venda.");
      if (canceled(sale) && !canceled(previousSale || {})) {
        if (titles.some(title=>cents(title.settledValue)>0)) throw new OperationError("Estorne as baixas das parcelas a prazo antes de cancelar a venda.");
        for (const title of titles) {
          const linked = financial.find(row=>row.id===title.id)!;
          Object.assign(linked,{status:"Cancelado",changeReason:sale.changeReason || sale.cancellationReason});
        }
      }
      continue;
    }
    if (sale.pdvTermStartDate !== undefined) throw new OperationError("A data da venda a prazo é definida pelo servidor.");
    if (pdvNeedsReview(sale.status) || canceled(sale)) continue;
    const breakdown = summarizePdvPayments(sale.pdvPayments,sale.value);
    if (breakdown.deferred<=0 && sale.paymentMethod!==PDV_TERM_METHOD) continue;
    if (sale.category!=="Venda PDV" || sale.status!=="Pedido confirmado" || (previousSale && !pdvNeedsReview(previousSale.status)) || !breakdown.complete || breakdown.deferred<=0) throw new OperationError("Confirme uma nova venda no PDV com o valor a prazo preenchido.");
    const customer = list(next.customers).find(row=>row.id===sale.customerId);
    if (!customer || customer.status==="Inativo" || customer.financialStatus==="Bloqueado") throw new OperationError("Selecione um cliente cadastrado e liberado para vender a prazo.");
    const used = termTitles(financial).filter(row=>row.customerId===customer.id&&!canceled(row)).reduce((sum,row)=>sum+Math.max(0,cents(row.value)-cents(previousTitles.find(old=>old.id===row.id)?.settledValue)),0);
    if (Number(customer.creditLimit||0)>0 && cents(customer.balancePosted)+used+cents(breakdown.deferred)>cents(customer.creditLimit)) throw new OperationError("Limite de crédito excedido para o valor a prazo.");
    const competenceDate=brazilDay(new Date(now));
    const terms=pdvTermsFrom(sale.pdvTerms);
    const schedule=terms?pdvTermSchedule(breakdown.deferred,terms,competenceDate):[];
    if (!terms || !schedule.length) throw new OperationError("Confira o número de parcelas e os dias de vencimento da venda a prazo.");
    sale.client=customer.name;
    sale.pdvTerms=terms;
    sale.pdvTermStartDate=competenceDate;
    for (const {number,value,dueDate} of schedule) {
      financial.push({id:`${PDV_TERM_TITLE_PREFIX}${sale.id}-${number}`,name:`Conta a receber • ${sale.id} • ${number}/${schedule.length}`,client:customer.name,customerId:customer.id,saleId:sale.id,sourceType:termOrigin,category:"Venda a prazo",transactionType:"Receber",status:"Em aberto",installmentNumber:number,installmentCount:schedule.length,value,settledValue:0,date:dueDate,dueDate,competenceDate,createdAt:now,paymentMethod:PDV_TERM_METHOD});
    }
  }
  assertAppendOnly(list(oldModules["Conciliações"]), list(modules["Conciliações"]), "Conciliações");
  for (const record of financial) {
    const oldRecord = list(oldModules.Financeiro).find(item => item.id === record.id);
    const key = sourceKey(record);
    if (key && (!oldRecord || sourceKey(oldRecord) !== key) && financial.some(item => item.id !== record.id && sourceKey(item) === key)) throw new OperationError("Título já gerado para esta origem e parcela.");
    if (record.fiscalDocumentKey && financial.some(item => item.id !== record.id && item.fiscalDocumentKey === record.fiscalDocumentKey && payable(item) === payable(record) && Number(item.installmentNumber || 1) === Number(record.installmentNumber || 1))) throw new OperationError("Documento fiscal já lançado nesta parcela.");
  }
  const accounts: ErpRecord[] = list(modules["Contas financeiras"]).length ? list(modules["Contas financeiras"]) : structuredClone(list(oldModules["Contas financeiras"]).length ? oldModules["Contas financeiras"] : defaultFinancialAccounts());
  const ledger = structuredClone(list(oldModules["Razão financeiro"]));
  const stock = structuredClone(list(oldModules["Livro de estoque"]));
  const audit = structuredClone(list(oldModules["Auditoria operacional"]));
  for(const employee of list(modules.Funcionários)) {
    const before=list(oldModules.Funcionários).find(item=>item.id===employee.id);
    if(employee.employeeSignature!==before?.employeeSignature)audit.push({id:`AUD-${crypto.randomUUID()}`,module:"Funcionários",recordId:employee.id,action:employee.employeeSignature?"Assinatura padrão cadastrada/atualizada":"Assinatura padrão removida",user:actor.username,createdAt:now,reason:"Cadastro de assinatura padrão para próximos atendimentos",changes:{assinaturaPadrao:{before:Boolean(before?.employeeSignature),after:Boolean(employee.employeeSignature)}}});
  }
  const addMovement = (movement: ErpRecord, collection = ledger) => { if (!collection.some(item => item.id === movement.id)) collection.push(movement); };
  for (const account of accounts) {
    if (!String(account.name || "").trim()) throw new OperationError("Informe o nome da conta financeira.");
    const before = list(oldModules["Contas financeiras"]).find(item => item.id === account.id);
    if (before && cents(before.openingBalance) !== cents(account.openingBalance)) throw new OperationError("Saldo inicial da conta é imutável. Faça um lançamento de ajuste.");
    addMovement({ id: `OPEN-ACCOUNT-${account.id}`, name: "Saldo inicial", accountId: account.id, signedValue: cash(cents(account.openingBalance)), createdAt: now, user: actor.username, kind: "Abertura" });
  }
  const resolveAccount = (entry: ErpRecord, legacy = false) => {
    let account = accounts.find(item => item.id === entry.accountId || item.name === entry.account);
    if (!account && legacy) {
      account = { id: `LEGACY-${normalize(entry.account || "Sem conta informada").replace(/[^a-z0-9]/g, "-")}`, name: entry.account || "Legado sem conta informada", type: "Legado", openingBalance: 0, status: "Ativo" };
      if (!accounts.some(item => item.id === account!.id)) accounts.push(account);
    }
    if (!account || (!legacy && account.status !== "Ativo")) throw new OperationError("Selecione uma conta financeira ativa.");
    return account;
  };
  // Vendas do PDV pagas na hora (dinheiro, PIX, cartão, outros) também entram no Financeiro,
  // com a baixa registrada na conta do meio de pagamento. Boleto fica em aberto; "A prazo" segue nas parcelas acima.
  const cashOrigin = "PDV à vista";
  const accountFor = (method: string) => {
    const type = method === "Dinheiro" ? "Caixa" : method === "PIX" ? "Pix" : /^Cartão/.test(method) ? "Cartão" : "Banco";
    const active = accounts.filter(item => item.status === "Ativo");
    return active.find(item => item.type === type) ?? active.find(item => item.type === "Banco") ?? active[0];
  };
  for (const sale of sales) {
    const previousSale = list(oldModules.Vendas).find(row => row.id === sale.id);
    const titleId = `${PDV_CASH_TITLE_PREFIX}${sale.id}`;
    const title = financial.find(row => row.id === titleId);
    const oldTitle = list(oldModules.Financeiro).find(row => row.id === titleId);
    if (oldTitle && title) {
      if (["saleId","sourceType","category","customerId","transactionType","value","competenceDate","installmentNumber"].some(key => !same(oldTitle[key], title[key]))) throw new OperationError("O lançamento da venda à vista é gerado pelo PDV. Cancele e refaça a venda para alterar seus dados.");
      if (canceled(title) && !canceled(oldTitle) && !canceled(sale)) throw new OperationError("Cancele a venda no PDV para cancelar o lançamento da venda à vista.");
      if (!canceled(sale) && (cents(sale.value) !== cents(previousSale?.value) || !same(sale.pdvPayments, previousSale?.pdvPayments))) throw new OperationError("Venda confirmada não pode mudar valor ou pagamento. Cancele e refaça a venda.");
      if (canceled(sale) && !canceled(previousSale || {}) && !canceled(title)) {
        const reason = String(sale.changeReason || sale.cancellationReason || "Venda cancelada no PDV");
        const reversals = list(title.reversalHistory);
        for (const entry of list(title.settlementHistory)) {
          if (!reversals.some(item => item.settlementId === entry.id)) reversals.push({ id: `CANCEL-${entry.id}`, settlementId: entry.id, reason });
        }
        Object.assign(title, { reversalHistory: reversals, status: "Cancelado", changeReason: reason });
      }
      continue;
    }
    if (oldTitle && !title) throw new OperationError("O lançamento da venda à vista não pode ser excluído. Cancele a venda no PDV.");
    if (title || sale.category !== "Venda PDV" || sale.status !== "Pedido confirmado" || canceled(sale)) continue;
    // Venda confirmada antes, sem forma de pagamento registrada: ao informar o pagamento agora (sem mudar o valor),
    // o título é lançado com a data da venda. Vendas antigas que já tinham pagamento continuam sem lançamento retroativo.
    const lateRecord = Boolean(previousSale) && !pdvNeedsReview(previousSale!.status) && !list(previousSale!.pdvPayments).length && list(sale.pdvPayments).length > 0 && cents(previousSale!.value) === cents(sale.value);
    if (previousSale && !pdvNeedsReview(previousSale.status) && !lateRecord) continue; // vendas antigas não são lançadas retroativamente aqui
    if (lateRecord && financial.some(row => row.id !== titleId && !canceled(row) && [row.saleId, row.sourceId, row.originKey].some(value => String(value || "") === String(sale.id)))) continue;
    const breakdown = summarizePdvPayments(sale.pdvPayments, Number(sale.value));
    const paidNow = breakdown.complete ? breakdown.net.filter(row => row.method !== PDV_TERM_METHOD) : [];
    const total = paidNow.reduce((sum, row) => sum + cents(row.amount), 0);
    if (total <= 0) continue;
    const settlements = paidNow.filter(row => row.method !== "Boleto").map(row => ({ row, account: accountFor(row.method) }));
    if (settlements.some(item => !item.account)) continue;
    const today = brazilDay(new Date(now));
    const saleDay = String(sale.date || "");
    const competenceDate = lateRecord && validPdvDate(saleDay) && saleDay <= today && !isLockedDate(saleDay, closedThrough(oldModules as never)) ? saleDay : today;
    financial.push({
      id: titleId, name: `Venda à vista • ${sale.id}`, client: sale.client, customerId: sale.customerId, saleId: sale.id, sourceType: cashOrigin,
      category: "Venda PDV", transactionType: "Receber", status: "Em aberto", installmentNumber: 1, installmentCount: 1, value: cash(total),
      date: competenceDate, dueDate: competenceDate, competenceDate, paymentMethod: paidNow.map(row => row.method).join(" + "),
      settlementHistory: settlements.map(({ row, account }) => ({ id: `PDV-${row.method.normalize("NFD").replace(/[^A-Za-z0-9]/g, "")}`, value: row.amount, principal: row.amount, method: row.method, accountId: account!.id, paymentDate: competenceDate })),
    });
  }
  for (const record of financial) {
    const before = list(oldModules.Financeiro).find(item => item.id === record.id);
    const history = list(record.settlementHistory);
    const reversals = list(record.reversalHistory);
    assertAppendOnly(list(before?.settlementHistory), history, "Histórico de baixas");
    assertAppendOnly(list(before?.reversalHistory), reversals, "Histórico de estornos");
    if (before && list(before.settlementHistory).length && ["value", "transactionType", "purchaseId", "serviceOrderId", "empenhoId"].some(key => !same(before[key], record[key]))) throw new OperationError("Título com baixa não pode alterar valor ou origem. Estorne e lance um novo título.");
    const oldHistory = list(before?.settlementHistory);
    const oldReversals = list(before?.reversalHistory);
    const oldPrincipal = oldHistory.filter(entry => !oldReversals.some(reversal => reversal.settlementId === entry.id)).reduce((sum, entry) => sum + cents(entry.principal ?? entry.value), 0);
    const baseline = before?._settlementOpening !== undefined ? cents(before._settlementOpening) : Math.max(0, cents(before?.settledValue ?? (/^(Paga|Recebida)$/i.test(before?.status || "") ? before?.value : 0)) - oldPrincipal);
    record._settlementOpening = cash(baseline);
    if (baseline) {
      const legacyAccount = resolveAccount({ account: before?.settlementAccount }, true);
      addMovement({ id: `OPEN-TITLE-${record.id}`, name: `Saldo legado • ${record.name}`, titleId: record.id, accountId: legacyAccount.id, signedValue: cash((payable(record) ? -1 : 1) * baseline), createdAt: now, user: actor.username, kind: "Saldo legado", legacy: true });
    }
    const reversalIds = new Set<string>();
    for (const reversal of reversals) {
      if (reversalIds.has(reversal.settlementId)) throw new OperationError("Esta baixa já foi estornada.");
      reversalIds.add(reversal.settlementId);
      const entry = history.find(item => item.id === reversal.settlementId);
      if (!entry && reversal.settlementId === `LEGACY-${record.id}` && baseline > 0) {
        if (!String(reversal.reason || "").trim()) throw new OperationError("Estorno exige motivo.");
        if (!oldReversals.some(item => item.id === reversal.id)) Object.assign(reversal, { createdAt: now, user: actor.username });
        const account = resolveAccount({ account: before?.settlementAccount }, true);
        addMovement({ id: `REV-${record.id}-${reversal.id}`, name: `Estorno de saldo legado • ${record.name}`, titleId: record.id, reversesMovementId: `OPEN-TITLE-${record.id}`, accountId: account.id, signedValue: cash((payable(record) ? 1 : -1) * baseline), createdAt: reversal.createdAt, user: reversal.user || actor.username, reason: reversal.reason, kind: "Estorno", legacy: true });
        continue;
      }
      if (!entry || !String(reversal.reason || "").trim()) throw new OperationError("Estorno exige uma baixa existente e um motivo.");
      if (!oldReversals.some(item => item.id === reversal.id)) Object.assign(reversal, { createdAt: now, user: actor.username });
      const account = resolveAccount(entry, oldHistory.some(item => item.id === entry.id));
      addMovement({ id: `REV-${record.id}-${reversal.id}`, name: `Estorno • ${record.name}`, titleId: record.id, settlementId: entry.id, reversesMovementId: `SET-${record.id}-${entry.id}`, accountId: account.id, signedValue: cash((payable(record) ? 1 : -1) * cents(entry.value)), createdAt: reversal.createdAt, user: reversal.user || actor.username, reason: reversal.reason, kind: "Estorno" });
    }
    let principal = reversalIds.has(`LEGACY-${record.id}`) ? 0 : baseline;
    let interest = 0;
    let discount = 0;
    for (const entry of history) {
      const isNew = !oldHistory.some(item => item.id === entry.id);
      if (isNew) {
        if (canceled(before || record)) throw new OperationError("Título cancelado não aceita baixa.");
        const nominal = cents(entry.principal ?? entry.value);
        if (nominal <= 0 || cents(entry.interest) < 0 || cents(entry.discount) < 0 || cents(entry.discount) > nominal + cents(entry.interest) || cents(entry.value) !== nominal + cents(entry.interest) - cents(entry.discount)) throw new OperationError("Valor da baixa, juros e desconto são inconsistentes.");
        Object.assign(entry, { principal: cash(nominal), createdAt: now, user: actor.username });
      }
      const account = resolveAccount(entry, !isNew);
      addMovement({ id: `SET-${record.id}-${entry.id}`, name: `Baixa • ${record.name}`, titleId: record.id, settlementId: entry.id, accountId: account.id, signedValue: cash((payable(record) ? -1 : 1) * cents(entry.value)), principal: entry.principal ?? entry.value, interest: entry.interest || 0, discount: entry.discount || 0, method: entry.method, paymentDate: entry.paymentDate || entry.createdAt?.slice(0, 10), createdAt: entry.createdAt || now, user: entry.user || actor.username, kind: "Baixa", legacy: !isNew });
      if (!reversalIds.has(entry.id)) { principal += cents(entry.principal ?? entry.value); interest += cents(entry.interest); discount += cents(entry.discount); }
    }
    if (principal > cents(record.value) && history.some(entry => !oldHistory.some(item => item.id === entry.id))) throw new OperationError("A baixa excede o saldo nominal do título.");
    if (canceled(record) && !canceled(before || {}) && principal > 0) throw new OperationError("Estorne as baixas antes de cancelar o título.");
    if (!history.length && !reversals.length && before && cents(record.settledValue) !== cents(before.settledValue)) throw new OperationError("Não edite a baixa diretamente. Use baixa ou estorno formal.");
    if (!before && cents(record.settledValue) > 0 && !history.length) throw new OperationError("Novo título liquidado exige uma baixa formal.");
    record.settledValue = cash(principal);
    record.interestValue = cash(interest);
    record.discountValue = cash(discount);
    record.competenceDate ||= record.date || now.slice(0, 10);
    record.dueDate ||= record.date || record.competenceDate;
    record.originKey = sourceKey(record) || record.originKey || `manual:${record.id}`;
    if (!history.length && !reversals.length && /^(Paga|Recebida)$/i.test(record.status || "") && before?.status !== record.status && principal < cents(record.value)) throw new OperationError("Use uma baixa formal para liquidar o título.");
    if (history.length || reversals.length) {
      record.status = canceled(record) ? record.status : principal >= cents(record.value) ? (payable(record) ? "Paga" : "Recebida") : principal > 0 ? (payable(record) ? "Paga parcialmente" : "Recebida parcialmente") : "Em aberto";
    }
  }
  const products = list(modules.Produtos);
  for (const product of products) {
    const before = list(oldModules.Produtos).find(item => item.id === product.id);
    const openingId = `OPEN-STOCK-${product.id}`;
    if (!stock.some(item => item.id === openingId)) addMovement({ id: openingId, productId: product.id, quantity: Number(before?.stockCurrent ?? product.stockCurrent ?? 0), kind: "Abertura", createdAt: now, user: actor.username, reason: "Saldo existente preservado na implantação do livro" }, stock);
    if (before && Number(product.stockCurrent || 0) !== Number(before.stockCurrent || 0)) {
      requireAction(actor, "estoque.ajustar");
      if (!String(product.stockAdjustmentReason || "").trim()) throw new OperationError("Ajuste de estoque exige motivo.");
      const delta = Number(product.stockCurrent || 0) - Number(before.stockCurrent || 0);
      if (!Number.isFinite(delta)) throw new OperationError("Quantidade inválida.");
      addMovement({ id: `ADJ-${crypto.randomUUID()}`, productId: product.id, quantity: delta, kind: "Ajuste", createdAt: now, user: actor.username, reason: product.stockAdjustmentReason }, stock);
      delete product.stockAdjustmentReason;
    }
  }
  for (const catalogItem of [...products, ...list(modules.Serviços)]) {
    if(catalogItem.tablePrices!==undefined&&(!validProductTablePrices(catalogItem.tablePrices)))throw new OperationError(`Tabela de preços inválida em ${catalogItem.name}. Informe preços positivos com até duas casas decimais.`);
    const wholesalePrice = catalogItem.wholesalePrice;
    const minimumQuantity = catalogItem.wholesaleMinimumQuantity;
    if ((wholesalePrice != null || minimumQuantity != null) && (!Number.isFinite(Number(wholesalePrice)) || Number(wholesalePrice) < 0 || !Number.isFinite(Number(minimumQuantity)) || Number(minimumQuantity) <= 0)) {
      throw new OperationError(`Preço de atacado inválido em ${catalogItem.name}. Informe preço não negativo e quantidade mínima maior que zero.`);
    }
    for (const line of list(catalogItem.technicalSheet)) {
      if (!products.some(component => component.id === line.productId) || !Number.isFinite(Number(line.quantityPerUnit)) || Number(line.quantityPerUnit) <= 0) throw new OperationError(`Ficha técnica inválida em ${catalogItem.name}. Vincule materiais válidos e quantidades maiores que zero.`);
    }
  }
  for (const purchase of list(modules.Compras)) {
    const before = list(oldModules.Compras).find(item => item.id === purchase.id);
    const receipts = list(purchase.receiptHistory);
    assertAppendOnly(list(before?.receiptHistory), receipts, "Recebimentos da compra");
    const items = list(purchase.purchaseItems);
    // Historical completed purchases are never received again during bootstrap.
    if (purchase.status === "Recebida" && before?.status !== "Recebida" && !receipts.some(receipt => !list(before?.receiptHistory).some(item => item.id === receipt.id))) {
      const lines = items.filter(item => item.kind !== "Serviço" && item.kind !== "Custo adicional").map(item => ({ itemId: item.id, productId: item.productId, quantity: Math.max(0, Number(item.quantity) - receipts.reduce((sum, receipt) => sum + list(receipt.items).filter(line => line.itemId === item.id).reduce((total, line) => total + Number(line.quantity), 0), 0)) })).filter(line => line.quantity > 0);
      if (lines.length) receipts.push({ id: `REC-${crypto.randomUUID()}`, items: lines, createdAt: now, user: actor.username });
    }
    const totals = new Map<string, number>();
    for (const receipt of receipts) {
      const isNew = !list(before?.receiptHistory).some(item => item.id === receipt.id);
      if (isNew && !list(receipt.items).length) throw new OperationError("Informe os itens recebidos.");
      if (isNew && canceled(purchase)) throw new OperationError("Compra cancelada não pode ser recebida.");
      if (isNew) { requireAction(actor, "compras.receber"); Object.assign(receipt, { createdAt: now, user: actor.username }); }
      for (const line of list(receipt.items)) {
        const item = items.find(item => item.id === line.itemId);
        const productId = line.productId || item?.productId;
        const quantity = Number(line.quantity);
        const total = (totals.get(line.itemId) || 0) + quantity;
        if (!item || !Number.isFinite(quantity) || quantity <= 0 || total > Number(item.quantity) + 0.000001 || !products.some(product => product.id === productId)) throw new OperationError("Recebimento inválido: vincule cada item a um produto e respeite a quantidade pendente.");
        if (isNew && item.productId && productId !== item.productId) throw new OperationError("Produto recebido difere do produto do pedido.");
        totals.set(line.itemId, total);
        if (isNew) {
          // Custo médio ponderado: o produto chegava ao cadastro com custo R$ 0,00 mesmo com a NF-e trazendo o valor.
          const product = products.find(entry => entry.id === productId);
          const unitCost = Number(item.unitValue ?? item.unitCost ?? item.unitPrice ?? 0);
          if (product && unitCost > 0) {
            const currentQuantity = Math.max(0, Number(product.stockCurrent || 0));
            const currentCost = Number(product.cost || 0);
            const base = currentCost > 0 ? currentQuantity : 0;
            product.cost = cash(Math.round(((currentCost * base) + (unitCost * quantity)) / (base + quantity) * 100));
            product.costUpdatedAt = now;
            product.costSource = `Média ponderada • compra ${purchase.id}`;
          }
        }
        addMovement({ id: `PUR-${purchase.id}-${receipt.id}-${line.itemId}`, productId, quantity, purchaseId: purchase.id, itemId: line.itemId, receiptId: receipt.id, kind: "Entrada", createdAt: receipt.createdAt, user: receipt.user || actor.username, reason: "Recebimento de compra" }, stock);
      }
      const receiptKeys = list(receipt.items).map(line => line.itemId);
      if (new Set(receiptKeys).size !== receiptKeys.length) throw new OperationError("Item repetido no recebimento.");
    }
    purchase.receiptHistory = receipts;
    if (receipts.length && !canceled(purchase)) purchase.status = items.filter(item => item.kind !== "Serviço" && item.kind !== "Custo adicional").every(item => (totals.get(item.id) || 0) >= Number(item.quantity)) ? "Recebida" : "Recebida parcialmente";
  }
  for (const entry of list(modules.Estoque)) {
    const before = list(oldModules.Estoque).find(item => item.id === entry.id);
    if (!entry.productId || same(before, entry)) continue;
    if (before) throw new OperationError("Movimento de estoque é imutável. Registre um ajuste compensatório.");
    const quantity = Number(entry.quantity);
    if (!products.some(product => product.id === entry.productId) || !Number.isFinite(quantity) || quantity <= 0 || !["Entrada", "Saída", "Ajuste", "Transferência"].includes(entry.movementType)) throw new OperationError("Movimento exige produto, tipo e quantidade válida.");
    if (!String(entry.changeReason || entry.description || "").trim()) throw new OperationError("Informe o motivo do movimento.");
    addMovement({ id: `MAN-${entry.id}`, productId: entry.productId, quantity: entry.movementType === "Transferência" ? 0 : entry.movementType === "Saída" ? -quantity : quantity, transferQuantity: entry.movementType === "Transferência" ? quantity : undefined, kind: entry.movementType, sourceType: entry.sourceType || "", sourceId: entry.sourceId || "", sourceName: entry.sourceName || "", destinationType: entry.destinationType || "Estoque central", destinationId: entry.destinationId || "", destinationName: entry.destinationName || "", createdAt: now, user: actor.username, reason: entry.changeReason || entry.description }, stock);
  }
  const catalogForUsage = [...products, ...list(modules.Serviços).map(item => ({...item, kind:"Serviço"}))].map((item: ErpRecord) => ({...item, id: String(item.id), name: String(item.name || ""), kind: String(item.kind || "Produto"), technicalSheet: item.technicalSheet}));
  // Reconcile against the immutable ledger, so retries and reopening do not consume twice.
  function reconcileConsumption(record: ErpRecord, field: string, desired: {productId:string;quantity:number}[], sourceType: string, sourceId: string) {
    const prior = stock.filter(row => row[field] === record.id && /^(OS-STOCK-|SALE-STOCK-|CONSUMPTION-)/.test(String(row.id)));
    const balances = new Map<string, {productId:string;type:string;location:string;quantity:number}>();
    for (const row of prior) {
      const type = row.sourceType || "Estoque central", location = row.sourceId || "";
      const key = JSON.stringify([row.productId,type,location]);
      const entry = balances.get(key) || {productId:row.productId,type,location,quantity:0};
      entry.quantity += Number(row.quantity); balances.set(key,entry);
    }
    for (const line of desired) {
      const key = JSON.stringify([line.productId,sourceType,sourceId]);
      const entry = balances.get(key) || {productId:line.productId,type:sourceType,location:sourceId,quantity:0};
      entry.quantity += line.quantity; balances.set(key,entry);
    }
    // Positive corrections return materials before any new withdrawals are checked.
    const corrections = [...balances.values()].map(row=>({...row,delta:-Math.round(row.quantity*1000)/1000})).filter(row=>row.delta!==0).sort((a,b)=>b.delta-a.delta);
    for (const row of corrections) {
      if (!products.some(product=>product.id===row.productId)) throw new OperationError("Material sem cadastro válido no catálogo.");
      if (row.delta<0 && stockBalanceAtLocation(stock,row.productId,row.type,row.location)+1e-9 < -row.delta) throw new OperationError("Saldo insuficiente no local de origem para ajustar o consumo.");
      const costMatches=products.filter(product=>product.id===row.productId);
      const costReference=field==="serviceOrderId"&&row.delta<0&&costMatches.length===1?financeCents(costMatches[0].cost):null;
      const valuation=costReference!==null&&costReference>0?{unitCostReferenceCents:costReference,costReferenceSource:"catalog_at_withdrawal"}:{};
      addMovement({id:`CONSUMPTION-${crypto.randomUUID()}`,productId:row.productId,[field]:record.id,quantity:row.delta,kind:row.delta>0?"Estorno":"Saída",sourceType:row.type,sourceId:row.location,createdAt:now,user:actor.username,reason:record.changeReason || record.cancellationReason || "Conferência do consumo registrado",...valuation},stock);
    }
  }
  for (const order of list(next.serviceOrders)) {
    const before = list(old.serviceOrders).find(item=>item.id===order.id);
    const items = list(order.catalogItems);
    for (const item of items) {
      const previous = list(before?.catalogItems).find(row=>row.id===item.id);
      const definition = catalogForUsage.find(row=>row.id===item.id);
      item.technicalSheetSnapshot = structuredClone(previous?.technicalSheetSnapshot ?? list(definition?.technicalSheet));
    }
    const tracked = stock.some(row=>row.serviceOrderId===order.id && /^(OS-STOCK-|CONSUMPTION-)/.test(String(row.id)));
    if (canceled(order)) {
      if(tracked && !canceled(before||{})) {
        if(!String(order.changeReason || order.cancellationReason || "").trim()) throw new OperationError("Informe o motivo do cancelamento para estornar os materiais.");
        reconcileConsumption(order,"serviceOrderId",[],"Estoque central","");
      }
      continue;
    }
    if (!/conclu[ií]da/i.test(order.status || "") || same(before,order)) continue;
    if (!tracked && /conclu[ií]da/i.test(before?.status || "")) continue;
    if (list(oldModules.Estoque).some(item=>item.serviceOrderId===order.id && /sa[ií]da/i.test(item.category||""))) continue;
    for (const item of items) if(list(item.technicalSheetSnapshot).length && !item.materialsConfirmed) throw new OperationError(`Confirme o consumo real dos materiais de ${item.name || item.id}.`);
    const definitions = items.map(item=>({id:String(item.id),kind:item.kind,technicalSheet:item.technicalSheetSnapshot}));
    const consumption = expandTechnicalSheet(items.map(item=>({...item,id:String(item.id)})),definitions);
    reconcileConsumption(order,"serviceOrderId",consumption,order.vehicleId?"Veículo":"Estoque central",String(order.vehicleId||""));
  }
  for (const sale of list(modules.Vendas)) {
    const before = list(oldModules.Vendas).find(item=>item.id===sale.id);
    // Proof is server-owned and append-only. Drafts and unrelated edits cannot
    // submit a forged approval, and old confirmed sales are never recalculated.
    const marginReason=sale.pdvMarginApprovalReason,marginBasis=sale.pdvMarginApprovalBasis;delete sale.pdvMarginApprovalReason;delete sale.pdvMarginApprovalBasis;
    const priorMarginProof=list(before?.pdvMarginApprovals);
    if(priorMarginProof.length)sale.pdvMarginApprovals=structuredClone(priorMarginProof);else delete sale.pdvMarginApprovals;
    if (pdvNeedsReview(sale.status) && sale.pdvPayments !== undefined && !same(before,sale)) {
      throw new OperationError("O pedido ainda aguarda conferência. Registre os pagamentos na confirmação online.");
    }
    if (!same(before,sale) && !pdvNeedsReview(sale.status) && !canceled(sale) && (sale.pdvPayments !== undefined || before?.pdvPayments !== undefined)) {
      const breakdown = summarizePdvPayments(sale.pdvPayments, sale.value);
      if (!breakdown.complete) throw new OperationError("A soma das formas de pagamento deve corresponder ao total da venda.");
      sale.pdvPayments = breakdown.net;
      if (breakdown.net.length) sale.paymentMethod = breakdown.net[0].method;
      if (breakdown.net.some(item=>item.method==="Boleto")) {
        const customer=list(next.customers).find(item=>item.id===sale.customerId);
        if(customer&&Number(customer.creditLimit||0)>0&&Number(customer.balancePosted||0)+Number(sale.value)>Number(customer.creditLimit))throw new OperationError("Limite de crédito excedido para o pedido.");
      }
    }
    const tracked = stock.some(row=>row.saleId===sale.id && /^(SALE-STOCK-|CONSUMPTION-)/.test(String(row.id)));
    if(before && !pdvNeedsReview(before.status) && pdvNeedsReview(sale.status))throw new OperationError("Não devolva um pedido confirmado para conferência. Cancele com motivo, se necessário.");
    const confirmsPending = pdvNeedsReview(before?.status) && !pdvNeedsReview(sale.status) && !canceled(sale);
    const newPdv = !before && sale.category === "Venda PDV" && sale.status === "Pedido confirmado";
    const manualLines = list(sale.purchaseItems).filter(item=>item.priceOverride===true);
    const changedManual = manualLines.some(item=>!list(before?.purchaseItems).some(old=>old.priceOverride===true&&String(old.productId||old.id)===String(item.productId||item.id)&&old.unitValue===item.unitValue&&old.catalogUnitValue===item.catalogUnitValue&&old.priceOverrideReason===item.priceOverrideReason));
    const removedAdjustment = list(before?.purchaseItems).some(old=>old.priceOverride===true&&list(sale.purchaseItems).some(item=>String(item.productId||item.id)===String(old.productId||old.id)&&item.priceOverride!==true));
    const validatedDraft = !before && pdvNeedsReview(sale.status) && sale.id===validatedPendingPdvId;
    if (!same(before,sale)&&!canceled(sale)&&(changedManual||removedAdjustment)&&!newPdv&&!confirmsPending&&!validatedDraft)throw new OperationError("Ajuste o preço no carrinho antes de confirmar a venda.");
    if (before&&!pdvNeedsReview(before.status)&&!canceled(sale)&&sale.category==="Venda PDV"&&sale.priceTable!==before.priceTable&&!(sale.priceTable==="Padrão"&&before.priceTable===undefined))throw new OperationError("A tabela de preços da venda confirmada não pode ser alterada.");
    if (confirmsPending || newPdv) {
      if(sale.status!=="Pedido confirmado")throw new OperationError("Conclua o pedido somente após a conferência online.");
      const items=list(sale.purchaseItems).map(item=>({id:item.productId||item.id,quantity:item.quantity,unitPrice:item.unitValue,priceOverride:item.priceOverride,priceOverrideReason:item.priceOverrideReason}));
      const declaredDiscount=items.reduce((sum,item)=>sum+cents(Number(item.unitPrice)*Number(item.quantity)),0)-cents(sale.value);
      try {
        const review=validatePdvProposal({items,customerId:sale.customerId,structureId:sale.structureId,discount:cash(declaredDiscount),paymentMethod:sale.paymentMethod,plannedPayments:sale.pdvPayments,terms:sale.pdvTerms,priceTable:sale.priceTable},list(next.customers),list(modules.Produtos),list(modules.Serviços),list(modules["Unidades e setores"]),actor.can(PDV_PRICE_PERMISSION));
        if(confirmsPending&&review.discount>0)requireAction(actor,"comercial.desconto.liberar");
        if(review.value!==sale.value)throw new OperationError("O total da venda mudou. Confira os itens e pagamentos.");
        sale.priceTable=review.priceTable;
        const validated = new Map(review.purchaseItems.map(item=>[item.id,item]));
        sale.purchaseItems=list(sale.purchaseItems).map(item=>{
          const check=validated.get(String(item.productId||item.id));
          const {priceOverride:_override,catalogUnitValue:_reference,priceOverrideReason:_reason,...rest}=item;
          return check?.priceOverride ? {...rest,priceOverride:true,catalogUnitValue:check.catalogUnitValue,priceRule:check.priceRule,priceOverrideReason:check.priceOverrideReason}:{...rest,priceRule:check?.priceRule??rest.priceRule};
        });
      }catch(error){
        if(error instanceof PdvDraftValidationError)throw new OperationError(error.message,422,error.code);
        throw error;
      }
    }
    const commercialChange=newPdv||confirmsPending||Boolean(before&&before.category==="Venda PDV"&&!pdvNeedsReview(before.status)&&pdvMarginTerms(sale)!==pdvMarginTerms(before));
    if(commercialChange&&!canceled(sale)&&!pdvNeedsReview(sale.status)){
      const margin=pdvMarginRequirement(sale,[...products,...list(modules.Serviços)].map(row=>({...row,id:String(row.id)})));
      if(margin.required){
        requireAction(actor,"aprovacoes.aprovar");
        const reason=pdvMarginReason(marginReason);
        if(!reason)throw new OperationError("Informe o motivo da autorização gerencial da margem (10 a 240 caracteres).",422,"PDV_MARGIN_APPROVAL_REQUIRED");
        if(marginBasis!==margin.fingerprint)throw new OperationError("A margem, o custo ou as condições da venda mudaram. Atualize e confirme a autorização.",409,"PDV_MARGIN_APPROVAL_STALE");
        sale.pdvMarginApprovals=[...priorMarginProof,{id:"APR-PDV-"+crypto.randomUUID(),approvedBy:actor.username,approvedAt:now,reason,fingerprint:margin.fingerprint,rule:margin.reason}];
      }
    }
    // Historical sales without ledger entries must not consume stock retroactively.
    if (pdvNeedsReview(sale.status) || (before && !tracked && !pdvNeedsReview(before.status)) || same(before,sale)) continue;
    if (canceled(sale) && !canceled(before||{}) && tracked && !String(sale.changeReason || sale.cancellationReason || "").trim()) throw new OperationError("Informe o motivo do cancelamento para estornar os materiais.");
    const definitions = list(sale.purchaseItems).map(item=>{
      const productId=String(item.productId||item.id);
      const previous=list(before?.purchaseItems).find(row=>String(row.productId||row.id)===productId);
      item.technicalSheetSnapshot=structuredClone(previous?.technicalSheetSnapshot ?? list(catalogForUsage.find(row=>row.id===productId)?.technicalSheet));
      return {id:productId,kind:item.kind,technicalSheet:item.technicalSheetSnapshot};
    });
    const items = list(sale.purchaseItems).map(item=>({id:String(item.productId||item.id),quantity:Number(item.quantity),kind:item.kind}));
    const consumption = canceled(sale)?[]:expandTechnicalSheet(items,definitions);
    reconcileConsumption(sale,"saleId",consumption,"Estoque central","");
  }
  // The reservation is a derived claim from the revision-checked OS set, not a
  // physical movement. Compare deficits so legacy shortages do not block unrelated edits.
  const priorReservations=projectOrderStockReservations(list(old.serviceOrders),list(oldModules.Produtos),list(oldModules.Serviços),list(oldModules["Livro de estoque"]));
  const nextReservations=projectOrderStockReservations(list(next.serviceOrders),products,list(modules.Serviços),stock);
  const shortage=newReservationShortfall(priorReservations.rows,nextReservations.rows);
  if(shortage)throw new OperationError(`Reserva de estoque indisponível para ${shortage.name} em ${shortage.type}${shortage.locationId?" • "+shortage.locationId:""}. Confira o saldo e as OS já programadas.`,409,"OS_STOCK_RESERVATION_CONFLICT");
  for (const product of products) {
    const balance = stock.filter(item => item.productId === product.id).reduce((sum, item) => sum + Math.round(Number(item.quantity) * 1000), 0) / 1000;
    if (!Number.isFinite(balance) || balance < -0.000001) throw new OperationError(`Estoque insuficiente: ${product.name}.`);
    product.stockCurrent = balance;
  }
  for (const order of list(next.serviceOrders)) {
    const before = list(old.serviceOrders).find(item => item.id === order.id);
    if (same(before, order)) continue;
    const equipmentIds = Array.isArray(order.equipmentIds) ? order.equipmentIds : order.equipmentId ? [order.equipmentId] : [];
    if (new Set(equipmentIds).size !== equipmentIds.length) throw new OperationError("Equipamento repetido na OS.");
    for (const equipmentId of equipmentIds) {
      const equipment = list(modules.Equipamentos).find(item => item.id === equipmentId);
      if (!equipment || (equipment.customerId ? equipment.customerId !== order.customerId : equipment.client !== order.client)) throw new OperationError("Equipamento não pertence ao cliente desta OS.");
      const linkedLocation = equipment.roomId || equipment.sectorId || equipment.unitId || equipment.structureId;
      if (linkedLocation && ![order.roomId, order.sectorId, order.unitId, order.structureId].includes(linkedLocation)) throw new OperationError("Equipamento pertence a outra unidade, setor ou ambiente.");
    }
  }
  for (const name of managed) if (modules[name] && !same(modules[name], oldModules[name])) throw new OperationError(`O livro ${name} é mantido exclusivamente pelo servidor.`);
  try { assertOrderScheduleChanges(list(old.serviceOrders),list(next.serviceOrders),list(modules.Funcionários)); }
  catch(error) {
    if(error instanceof OrderScheduleConflict||error instanceof OrderScheduleAvailability)throw new OperationError(error.message,409,error.code);
    throw new OperationError(error instanceof Error?error.message:"Programação inválida.",422);
  }
  auditChanges(list(old.customers), list(next.customers), "Clientes", actor, now, audit);
  auditChanges(list(old.serviceOrders), list(next.serviceOrders), "OS", actor, now, audit);
  for (const module of new Set([...Object.keys(oldModules), ...Object.keys(modules)])) if (!managed.has(module) && module !== "Auditoria") auditChanges(list(oldModules[module]), list(modules[module]), module, actor, now, audit);
  modules["Contas financeiras"] = accounts;
  modules["Razão financeiro"] = ledger;
  modules["Livro de estoque"] = stock;
  auditChanges(list(oldModules["Razão financeiro"]), ledger, "Razão financeiro", actor, now, audit);
  auditChanges(list(oldModules["Livro de estoque"]), stock, "Livro de estoque", actor, now, audit);
  modules["Auditoria operacional"] = audit;
  // The client audit remains available for compatibility; the operational audit is server-authored.
  next._erpLedgerVersion = 1;
  return next;
}

export type OperationalCommand = { idempotencyKey: string; action: string; recordId?: string; expectedRecord?: ErpRecord; data: ErpRecord };
export function applyOperationalCommand(state: ErpState, command: OperationalCommand, actor: Actor, now = new Date().toISOString()) {
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(command.idempotencyKey || "")) throw new OperationError("Identificador idempotente inválido.");
  const fingerprint = JSON.stringify({ action: command.action, recordId: command.recordId, data: command.data });
  const isPdvSync=command.action==="pdv-sync-draft";
  const isManagerBilling=command.action==="os-financial-review";
  const isSourceReview=command.action==="crm-source-review";
  const isAcquisitionCost=command.action==="crm-acquisition-cost";
  const isPrivatePlan=command.action==="private-plan-draft";
  const isPrivatePlanReview=command.action==="private-plan-review";
  const isPrivatePlanLifecycle=command.action==="private-plan-lifecycle-review";
  const isPrivatePlanGeneration=command.action==="private-plan-generate";
  if(isPrivatePlanGeneration||isPrivatePlanLifecycle){for(const permission of privatePlanPermissions)requireAction(actor,permission);requireAction(actor,"os.editar");}
  if(isPrivatePlan||isPrivatePlanReview)for(const permission of privatePlanPermissions)requireAction(actor,permission);
  if(isAcquisitionCost)for(const permission of acquisitionCostPermissions)requireAction(actor,permission);
  if(isSourceReview){requireAction(actor,"comercial.editar");requireAction(actor,"aprovacoes.aprovar");}
  if(isManagerBilling)for(const permission of managerBillingPermissions)requireAction(actor,permission);
  if(isPdvSync){
    requireAction(actor,"comercial.editar");
    if(!pdvDraftIdValid(command.recordId)||command.recordId!==command.idempotencyKey)throw new OperationError("Identificador do rascunho inválido.");
  }
  if(command.action==="reconcile"&&command.data?.bankEvidence!==undefined)requireAction(actor,"financeiro.conciliar");
  const existing = state._operations?.[command.idempotencyKey];
  if (existing) {
    if (existing.fingerprint !== fingerprint) throw new OperationError("Identificador já usado para outra operação.", 409);
    if(isManagerBilling){
      const titles=list(state.moduleRecords?.Financeiro).filter(r=>r.serviceOrderId===command.recordId);
      const order=list(state.serviceOrders).find(r=>r.id===command.recordId);
      if(titles.length!==1||titles[0].value!==command.data.amount||titles[0].customerId!==command.data.customerId||titles[0].status!=="Em aberto"||titles[0].competenceDate!==command.data.competenceDate||titles[0].dueDate!==command.data.dueDate||order?.fieldBilling?.mode!=="confirmed"||order?.total!==command.data.amount)throw new OperationError("A conferência anterior consta no histórico, mas o título mudou. Consulte o financeiro.",409);
    }
    if(isPrivatePlanLifecycle){const rows=list(state.moduleRecords?.[PRIVATE_PLAN_LIFECYCLE_MODULE]).filter(r=>r.id==="MAN-LIFE-"+command.idempotencyKey);if(rows.length!==1||rows[0].activationId!==command.data.activationId||rows[0].status!=="Conferido — sem alteração"||!same(rows[0].snapshot,command.data.snapshot))throw new OperationError("Revisão anterior não confirmada. Consulte o histórico.",409);}
    if(isPrivatePlanGeneration&&!confirmPrivateGeneration(state,"MAN-ACT-"+command.idempotencyKey,command.data.contractId,command.data.draftId,command.data.totalCents,command.data.reviewId))throw new OperationError("Ativação anterior não confirmada. Confira os vínculos antes de repetir.",409);
    if(isPrivatePlanReview){
      const checks=list(state.moduleRecords?.[PRIVATE_PLAN_REVIEW_MODULE]).filter(r=>r.id==="MAN-REVIEW-"+command.idempotencyKey);
      if(checks.length!==1||checks[0].draftId!==command.data.draftId||checks[0].status!=="Conferido para geração")throw new OperationError("Conferência anterior não confirmada. Confira o histórico.",409);
    }
    if(isPrivatePlan){
      const rows=list(state.moduleRecords?.[PRIVATE_PLAN_MODULE]).filter(r=>r.id==="MAN-DRAFT-"+command.idempotencyKey);
      if(rows.length!==1||rows[0].operationId!==command.idempotencyKey||rows[0].status!=="Rascunho")throw new OperationError("Rascunho anterior não confirmado. Confira o histórico.",409);
    }
    if(isAcquisitionCost){
      const rows=list(state.moduleRecords?.[ACQUISITION_COST_MODULE]).filter(r=>r.id==="CAC-"+command.idempotencyKey);
      if(rows.length!==1||rows[0].amountCents!==command.data.amountCents||rows[0].period!==command.data.period||rows[0].source!==command.data.source)throw new OperationError("Registro gerencial anterior não confirmado. Confira o histórico.",409);
    }
    if(isSourceReview){
      const quote=list(state.moduleRecords?.Orçamentos).filter(row=>row.id===command.recordId);
      if(quote.length!==1||quote[0].crmAcquisitionSource!==command.data.source||quote[0].crmAcquisitionReview?.operationId!==command.idempotencyKey)throw new OperationError("A revisão anterior não consta no orçamento. Confira antes de repetir.",409);
    }
    if(isPdvSync&&!list(state.moduleRecords?.Vendas).some(row=>row.id===command.recordId)){
      throw new OperationError("O envio existe na auditoria, mas o pedido não está no histórico atual. Preserve o rascunho e confira a venda com o responsável.",409,"PDV_DRAFT_RECONCILE");
    }
    return { state, replay: true };
  }
  if(isPrivatePlanLifecycle){
    let entry:ReturnType<typeof preparePrivatePlanLifecycleReview>;
    try{entry=preparePrivatePlanLifecycleReview(state,command.data||{},actor.username,now,command.idempotencyKey);}
    catch(error){throw new OperationError(error instanceof Error?error.message:"Revisão inválida.",409);}
    const next=structuredClone(state),modules=next.moduleRecords||={};
    modules[PRIVATE_PLAN_LIFECYCLE_MODULE]=[...list(modules[PRIVATE_PLAN_LIFECYCLE_MODULE]),entry];
    modules["Auditoria operacional"]=[...list(modules["Auditoria operacional"]),{id:"AUD-"+entry.id,module:PRIVATE_PLAN_LIFECYCLE_MODULE,recordId:entry.id,action:"Conferência de vigência anual",user:actor.username,displayName:actor.displayName||actor.username,createdAt:now,reason:entry.reason}];
    next._operations={...(state._operations||{}),[command.idempotencyKey]:{fingerprint,createdAt:now,user:actor.username}};
    return {state:next,replay:false};
  }
  if(isPrivatePlanGeneration){
    let planned:PrivateGeneration;
    try{planned=preparePrivatePlanGeneration(state,command.data||{},actor.username,now,command.idempotencyKey);}
    catch(error){throw new OperationError(error instanceof Error?error.message:"Geração inválida.",409);}
    const next=structuredClone(state),modules=next.moduleRecords||={};
    modules.Financeiro=[...list(modules.Financeiro),...planned.titles];
    next.serviceOrders=[...list(next.serviceOrders),...planned.visits];
    const prepared=prepareOperationalState(state,next,actor,now,undefined,undefined,undefined,planned);
    const beforeModules=state.moduleRecords||{},after=prepared.moduleRecords!;
    const oldTitles=list(beforeModules.Financeiro),oldOrders=list(state.serviceOrders),newTitles=list(after.Financeiro),newOrders=list(prepared.serviceOrders);
    // Final validation must not change any unrelated business record or money.
    if(!same(state.customers,prepared.customers)||!same(oldTitles,newTitles.filter(r=>oldTitles.some(o=>o.id===r.id)))||!same(oldOrders,newOrders.filter(r=>oldOrders.some(o=>o.id===r.id)))||newTitles.length!==oldTitles.length+12||newOrders.length!==oldOrders.length+2)throw new OperationError("A base requer conferência antes de gerar o plano; nenhuma alteração foi gravada.",409);
    for(const name of new Set([...Object.keys(beforeModules),...Object.keys(after)]))if(!["Financeiro","Auditoria operacional"].includes(name)&&!same(list(beforeModules[name]),list(after[name])))throw new OperationError("A geração alteraria registros de "+name+". Confira a base antes de repetir.",409);
    const oldAudit=list(beforeModules["Auditoria operacional"]),generatedAudit=list(after["Auditoria operacional"]);
    const createdIds=new Set([...planned.titles,...planned.visits].map(row=>row.id));
    if(!same(oldAudit,generatedAudit.slice(0,oldAudit.length))||generatedAudit.slice(oldAudit.length).some(a=>!createdIds.has(a.recordId)||!["Financeiro","OS"].includes(a.module)))throw new OperationError("A geração alteraria a auditoria de outros registros.",409);
    for(const title of newTitles.filter(r=>createdIds.has(r.id)))if(title.status!=="Em aberto"||title.settledValue!==0||list(title.settlementHistory).length||list(title.reversalHistory).length)throw new OperationError("Geração deve criar somente títulos em aberto.",409);
    for(const order of newOrders.filter(r=>createdIds.has(r.id)))if(order.status!=="Rascunho"||order.date||order.time||order.tech||order.total!==0||order.noCharge!==true)throw new OperationError("As visitas devem permanecer como rascunhos sem horário.",409);
    after[PRIVATE_PLAN_ACTIVATION_MODULE]=[...list(beforeModules[PRIVATE_PLAN_ACTIVATION_MODULE]),planned.activation];
    if(!confirmPrivateGeneration(prepared,String(planned.activation.id),planned.activation.contractId,planned.activation.draftId,planned.activation.totalCents,planned.activation.reviewId))throw new OperationError("Os vínculos gerados não correspondem ao plano conferido.",409);
    after["Auditoria operacional"]=[...generatedAudit,{id:"AUD-"+planned.activation.id,module:PRIVATE_PLAN_ACTIVATION_MODULE,recordId:planned.activation.id,action:"Ativação do plano anual",user:actor.username,displayName:actor.displayName||actor.username,createdAt:now,reason:planned.activation.reason}];
    prepared._operations={...(state._operations||{}),[command.idempotencyKey]:{fingerprint,createdAt:now,user:actor.username}};
    return {state:prepared,replay:false};
  }
  if(isPrivatePlanReview){
    let entry:ReturnType<typeof preparePrivatePlanActivationReview>;
    try{entry=preparePrivatePlanActivationReview(state,command.data||{},actor.username,now,command.idempotencyKey);}
    catch(error){throw new OperationError(error instanceof Error?error.message:"Conferência inválida.",409);}
    const next=structuredClone(state),modules=next.moduleRecords||={};
    modules[PRIVATE_PLAN_REVIEW_MODULE]=[...list(modules[PRIVATE_PLAN_REVIEW_MODULE]),entry];
    modules["Auditoria operacional"]=[...list(modules["Auditoria operacional"]),{id:"AUD-"+entry.id,module:PRIVATE_PLAN_REVIEW_MODULE,recordId:entry.id,action:"Conferência de ativação anual",user:actor.username,displayName:actor.displayName||actor.username,createdAt:now,reason:entry.reason}];
    next._operations={...(state._operations||{}),[command.idempotencyKey]:{fingerprint,createdAt:now,user:actor.username}};
    return {state:next,replay:false};
  }
  if(isPrivatePlan){
    let entry:ReturnType<typeof preparePrivatePlanDraft>;
    try{entry=preparePrivatePlanDraft(state,command.data||{},actor.username,now,command.idempotencyKey);}
    catch(error){throw new OperationError(error instanceof Error?error.message:"Rascunho inválido.",409);}
    const next=structuredClone(state),modules=next.moduleRecords||={};
    modules[PRIVATE_PLAN_MODULE]=[...list(modules[PRIVATE_PLAN_MODULE]),entry];
    modules["Auditoria operacional"]=[...list(modules["Auditoria operacional"]),{id:"AUD-"+entry.id,module:PRIVATE_PLAN_MODULE,recordId:entry.id,action:entry.supersedes?"Revisão de rascunho anual":"Rascunho anual registrado",user:actor.username,displayName:actor.displayName||actor.username,createdAt:now,reason:entry.reason}];
    next._operations={...(state._operations||{}),[command.idempotencyKey]:{fingerprint,createdAt:now,user:actor.username}};
    return {state:next,replay:false};
  }
  if(isAcquisitionCost){
    let entry:ReturnType<typeof prepareAcquisitionCost>;
    try{entry=prepareAcquisitionCost(state,command.data||{},actor.username,now,command.idempotencyKey);}
    catch(error){throw new OperationError(error instanceof Error?error.message:"Conferência de custo inválida.",409);}
    const next=structuredClone(state),modules=next.moduleRecords||={};
    modules[ACQUISITION_COST_MODULE]=[...list(modules[ACQUISITION_COST_MODULE]),entry];
    modules["Auditoria operacional"]=[...list(modules["Auditoria operacional"]),{id:"AUD-"+entry.id,module:ACQUISITION_COST_MODULE,recordId:entry.id,action:entry.supersedes?"Revisão de custo gerencial":"Registro de custo gerencial",user:actor.username,displayName:actor.displayName||actor.username,createdAt:now,reason:entry.reason}];
    next._operations={...(state._operations||{}),[command.idempotencyKey]:{fingerprint,createdAt:now,user:actor.username}};
    return {state:next,replay:false};
  }
  if(isSourceReview){
    let plan:ReturnType<typeof prepareAcquisitionReview>;
    try{plan=prepareAcquisitionReview(state,String(command.recordId||""),command.data||{},actor.username,now,command.idempotencyKey);}
    catch(error){throw new OperationError(error instanceof Error?error.message:"Revisão comercial inválida.",409);}
    const next=structuredClone(state),modules=next.moduleRecords||{},quote=list(modules.Orçamentos).find(row=>row.id===command.recordId)!;
    quote.crmAcquisitionSource=plan.review.source;quote.crmAcquisitionReview=plan.review;
    const audit=list(modules["Auditoria operacional"]);
    modules["Auditoria operacional"]=[...audit,{id:"AUD-CRM-ORIGEM-"+command.idempotencyKey,module:"Orçamentos",recordId:quote.id,action:"Conferência de origem comercial",user:actor.username,displayName:actor.displayName||actor.username,createdAt:now,reason:plan.review.reason,changes:{crmAcquisitionSource:{before:plan.review.previous,after:plan.review.source}}}];
    next._operations={...(state._operations||{}),[command.idempotencyKey]:{fingerprint,createdAt:now,user:actor.username}};
    return {state:next,replay:false};
  }
  if(isManagerBilling){
    let review:ReturnType<typeof validateManagerBilling>;
    try{review=validateManagerBilling(list(state.serviceOrders),list(state.customers),state.moduleRecords||{},String(command.recordId||""),command.data||{},brazilDay(new Date(now)));}
    catch(error){throw new OperationError(error instanceof Error?error.message:"Conferência inválida.",409,"OS_BILLING_REVIEW_REQUIRED");}
    const next=structuredClone(state),order=list(next.serviceOrders).find(o=>o.id===command.recordId)!;
    Object.assign(order,{total:review.billing.amount,paymentMethod:review.billing.method,fieldBilling:review.billing,changeReason:"Conferência financeira do gestor: "+review.reason});
    const prepared=prepareOperationalState(state,next,actor,now,undefined,{id:order.id,competenceDate:review.competenceDate,dueDate:review.dueDate});
    const title=list(prepared.moduleRecords?.Financeiro).filter(r=>r.serviceOrderId===order.id);
    if(title.length!==1||title[0].id!=="FIN-OS-"+order.id||title[0].value!==review.billing.amount||title[0].customerId!==review.candidate.customerId||title[0].status!=="Em aberto"||cents(title[0].settledValue)!==0||title[0].competenceDate!==review.competenceDate||title[0].dueDate!==review.dueDate)throw new OperationError("O lançamento não pôde ser confirmado de forma única.",409);
    // Never use this targeted action as a mass repair of payments or stock.
    if(!same(list(state.moduleRecords?.["Livro de estoque"]),list(prepared.moduleRecords?.["Livro de estoque"]))||list(prepared.moduleRecords?.["Razão financeiro"]).some(r=>!list(state.moduleRecords?.["Razão financeiro"]).some(old=>old.id===r.id)&&!(r.kind==="Abertura"&&cents(r.signedValue)===0)))throw new OperationError("Há movimentos antigos para conferir antes de registrar a OS.",409);
    const beforeTitles=list(state.moduleRecords?.Financeiro);
    const otherTitles=list(prepared.moduleRecords?.Financeiro).filter(r=>r.id!==title[0].id);
    const monetary=(r:ErpRecord)=>[r.id,r.value,r.status,cents(r.settledValue),r.transactionType,r.serviceOrderId,r.competenceDate??r.date,r.dueDate??r.date];
    if(!same(beforeTitles.map(monetary),otherTitles.map(monetary)))throw new OperationError("Há lançamentos financeiros antigos que precisam de conferência separada.",409);
    prepared._operations[command.idempotencyKey]={fingerprint,createdAt:now,user:actor.username};
    return {state:prepared,replay:false};
  }
  const next = structuredClone(state);
  const modules = next.moduleRecords ||= {};
  const module = command.action === "period-close" ? LOCK_MODULE : command.action === "merge-customers" ? "Auditoria" : ["settle", "reverse", "cancel", "dates", "recurring"].includes(command.action) ? "Financeiro" : command.action === "receive" ? "Compras" : command.action === "account" ? "Contas financeiras" : ["stock","stock-transfer"].includes(command.action) ? "Estoque" : command.action === "tool" ? "Ferramentas" : command.action === "reconcile" ? "Conciliações" : command.action === "approval-decide" ? "Aprovações" : command.action === "pdv-sync-draft" ? "Vendas" : "";
  if (!module) throw new OperationError("Operação desconhecida.");
  const records = modules[module] ||= [];
  const record = records.find(item => item.id === command.recordId);
  if (command.expectedRecord && !same(record, command.expectedRecord)) throw new OperationError("Registro alterado por outro usuário. Atualize antes de continuar.", 409);
  const data = command.data || {};
  if (["settle", "reverse", "cancel", "dates", "receive", "approval-decide"].includes(command.action) && !record) throw new OperationError("Registro não encontrado.", 404);
  const operationId = `OP-${command.idempotencyKey}`;
  switch (command.action) {
    case "pdv-sync-draft": {
      if(record){
        // The normal online sale may have reached the DB before its response was lost.
        // The same ID and exact business fields allow recovery without rewriting it.
        const overrideReason=(item:ErpRecord)=>item.priceOverride!==true||item.priceOverrideReason==null?"":normalizePdvPriceOverrideReason(item.priceOverrideReason)||null;
        const expectedLines=(items:unknown)=>list(items).map(item=>[String(item.productId||item.id),Number(item.quantity),cents(item.unitValue??item.unitPrice),item.priceOverride===true,overrideReason(item)]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])));
        const expectedDiscount=expectedLines(data.items).reduce((sum,item)=>sum+Math.round(Number(item[1])*Number(item[2])),0)-cents(record.value);
        const submitted = summarizePdvPayments(data.plannedPayments, Number(record.value));
        const paymentMatches = record.pdvPayments === undefined || (submitted.complete && same(record.pdvPayments, submitted.net));
        const termMatches=record.pdvTerms===undefined || same(pdvTermsFrom(data.terms),record.pdvTerms);
        if(paymentMatches&&termMatches&&normalizePdvPriceTable(record.priceTable)===normalizePdvPriceTable(data.priceTable)&&list(data.items).length>0&&same(expectedLines(record.purchaseItems),expectedLines(data.items))&&String(record.customerId||"")===String(data.customerId||"")&&String(record.structureId||"")===String(data.structureId||"")&&String(record.paymentMethod||"")===String(data.paymentMethod||"")&&expectedDiscount===cents(data.discount)){
          return {state,replay:true};
        }
        throw new OperationError("Este identificador já consta no histórico com dados diferentes. Confira o pedido antes de descartar a cópia local.",409);
      }
      try{
        const sale=validatePdvProposal(data,list(state.customers),list(modules.Produtos),list(modules.Serviços),list(modules["Unidades e setores"]),actor.can(PDV_PRICE_PERMISSION));
        if(sale.discount>0&&!actor.can("comercial.desconto.liberar"))throw new PdvDraftValidationError("Este desconto exige autorização. Remova o desconto ou solicite liberação.");
        records.push({id:command.recordId,name:`Venda • ${sale.client}`,...sale,status:PDV_REVIEW_STATUS,category:"Venda PDV",description:`Subtotal R$ ${sale.subtotal.toFixed(2).replace(".",",")} • desconto R$ ${sale.discount.toFixed(2).replace(".",",")}`, createdAt:now,date:now.slice(0,10)});
      }catch(error){
        if(error instanceof PdvDraftValidationError)throw new OperationError(error.message,422,error.code);
        throw error;
      }
      break;
    }
    case "settle": {
      requireAction(actor, "financeiro.baixar");
      const principal = cents(data.principal);
      if (data.pdvSaleId!==undefined) {
        requireAction(actor,"comercial.editar");
        requireAction(actor,"financeiro.visualizar");
        const source=typeof data.pdvSaleId==="string"?list(modules.Vendas).find(row=>row.id===data.pdvSaleId):undefined;
        const title=record as Receivable;
        if(!source||canceled(source)||pdvNeedsReview(source.status)||!isPdvTermTitle(title,source.id)) throw new OperationError("A parcela não pertence a uma venda a prazo confirmada.");
        if(!command.expectedRecord||principal<=0||principal>openReceivableCents(title)||typeof data.principal!=="number"||Math.abs(data.principal*100-principal)>0.001||cents(data.interest)!==0||cents(data.discount)!==0) throw new OperationError("Informe um valor recebido que não ultrapasse o saldo da parcela.");
        if(!PDV_SETTLEMENT_METHODS.some(method=>method===data.method)||!validPdvDate(data.paymentDate)||data.paymentDate>brazilDay(new Date(now)))throw new OperationError("Confira a forma de pagamento e a data do recebimento.");
        if(!list(modules["Contas financeiras"]).some(row=>row.id===data.accountId&&row.status==="Ativo"))throw new OperationError("Selecione uma conta financeira ativa para o recebimento.");
      }
      record!.settlementHistory = [...list(record!.settlementHistory), { id: operationId, principal: cash(principal), value: cash(principal + cents(data.interest) - cents(data.discount)), interest: cash(cents(data.interest)), discount: cash(cents(data.discount)), accountId: data.accountId, method: data.method, paymentDate: data.paymentDate || now.slice(0, 10), createdAt: now }];
      break;
    }
    case "reverse":
      requireAction(actor, "financeiro.estornar");
      record!.reversalHistory = [...list(record!.reversalHistory), { id: operationId, settlementId: data.settlementId, reason: data.reason, createdAt: now }];
      break;
    case "cancel":
      requireAction(actor, "financeiro.editar");
      record!.status = "Cancelada"; record!.changeReason = data.reason;
      break;
    case "dates":
      requireAction(actor, "financeiro.editar");
      if (![data.competenceDate, data.dueDate].every(value => /^\d{4}-\d{2}-\d{2}$/.test(value || "") && !Number.isNaN(Date.parse(value)))) throw new OperationError("Informe competência e vencimento válidos.");
      record!.competenceDate = data.competenceDate; record!.dueDate = data.dueDate; record!.date = data.dueDate; record!.changeReason = data.reason || "Datas do título atualizadas";
      break;
    case "receive":
      requireAction(actor, "compras.receber");
      if (record!.approvalRequired && record!.approvalStatus !== "Aprovado") throw new OperationError("Esta compra depende de aprovação por alçada antes do recebimento.",409);
      record!.receiptHistory = [...list(record!.receiptHistory), { id: operationId, items: data.items, createdAt: now }];
      break;
    case "account":
      requireAction(actor, "financeiro.editar");
      if (!records.length) records.push(...defaultFinancialAccounts());
      records.push({ id: operationId, name: String(data.name || "").trim(), type: data.type || "Banco", openingBalance: cash(cents(data.openingBalance)), status: "Ativo", createdAt: now });
      break;
    case "tool": {
      requireAction(actor, "estoque.editar");
      if (!String(data.name || "").trim() || !String(data.vehicleId || "").trim() || !["Em uso","Em manutenção","Avariada","Baixada"].includes(String(data.condition || ""))) throw new OperationError("Informe ferramenta, veículo e condição válida.");
      const history=list(record?.history);
      const change={id:operationId,vehicleId:String(data.vehicleId).trim(),condition:String(data.condition),serialNumber:String(data.serialNumber||"").trim(),user:actor.username,createdAt:now};
      if(record){record.name=String(data.name).trim();record.vehicleId=change.vehicleId;record.condition=change.condition;record.serialNumber=change.serialNumber;record.history=[...history,change];record.updatedAt=now;record.updatedBy=actor.username;}
      else records.push({id:operationId,name:String(data.name).trim(),kind:"Ferramenta",vehicleId:change.vehicleId,condition:change.condition,serialNumber:change.serialNumber,history:[change],createdAt:now,createdBy:actor.username});
      break;
    }
    case "stock":
      requireAction(actor, data.movementType === "Ajuste" ? "estoque.ajustar" : "estoque.editar");
      records.push({ id: operationId, name: `${data.movementType} de estoque`, productId: data.productId, quantity: data.quantity, movementType: data.movementType, destinationType: data.destinationType || "Estoque central", destinationId: data.destinationId || "", destinationName: data.destinationName || "", changeReason: data.reason, description: data.reason, createdAt: now });
      break;
    case "stock-transfer":
      requireAction(actor, "estoque.editar");
      if (!(Number(data.quantity) > 0) || !String(data.sourceType || "").trim() || !String(data.destinationType || "").trim()) throw new OperationError("Transferência exige quantidade, origem e destino.");
      if (stockLocationKey(data.sourceType,data.sourceId,data.sourceName) === stockLocationKey(data.destinationType,data.destinationId,data.destinationName)) throw new OperationError("Origem e destino da transferência devem ser diferentes.");
      {
        const book=list(modules["Livro de estoque"]);
        const productMovements=book.filter(item=>String(item.productId)===String(data.productId));
        const calculated=stockBalanceAtLocation(book,String(data.productId),String(data.sourceType),String(data.sourceId||""),String(data.sourceName||""));
        const sourceBalance=!productMovements.length && String(data.sourceType)==="Estoque central" ? Number(list(modules.Produtos).find(item=>item.id===data.productId)?.stockCurrent||0) : calculated;
        if(sourceBalance + 1e-9 < Number(data.quantity)) throw new OperationError(`Saldo insuficiente na origem: disponível ${sourceBalance}.`);
      }
      records.push({ id: operationId, name: "Transferência de estoque", productId: data.productId, quantity: data.quantity, movementType: "Transferência", sourceType: data.sourceType, sourceId: data.sourceId || "", sourceName: data.sourceName || "", destinationType: data.destinationType, destinationId: data.destinationId || "", destinationName: data.destinationName || "", changeReason: data.reason || "Transferência interna", description: data.reason || "Transferência interna", createdAt: now });
      break;
    case "approval-decide": {
      requireAction(actor, "aprovacoes.aprovar");
      const decision = data.decision === "Aprovado" ? "Aprovado" : data.decision === "Rejeitado" ? "Rejeitado" : "";
      if(record?.sourceModule==="Orçamentos"){
        const quote=list(modules.Orçamentos).find(row=>row.id===record.sourceId);
        const catalog=[...list(modules.Produtos),...list(modules.Serviços)].map(row=>({...row,id:String(row.id)}));
        if(!quote||record.status!=="Pendente"||!budgetApprovalRequirement(quote,catalog,commercialDiscountLimit(list(modules.Funcionários),quote.commercialPriceOwner)).required||
          budgetApprovalRequirement(quote,catalog,commercialDiscountLimit(list(modules.Funcionários),quote.commercialPriceOwner)).fingerprint!==record.controlFingerprint)throw new OperationError("A condição comercial ou a margem mudou. Reabra e salve o orçamento para gerar uma nova análise.",409,"STALE_BUDGET_APPROVAL");
      }
      if (!decision || !String(data.reason || "").trim()) throw new OperationError("Aprovação exige decisão e justificativa.");
      record!.status=decision; record!.decidedAt=now; record!.decidedBy=actor.username; record!.decisionReason=String(data.reason).trim();
      const sourceModule=String(record!.sourceModule||""); const sourceId=String(record!.sourceId||"");
      const source=list(modules[sourceModule]).find(item=>item.id===sourceId);
      if(source){ source.approvalStatus=decision; source.approvalDecidedAt=now; source.approvalDecidedBy=actor.username; source.approvalDecisionReason=record!.decisionReason; }
      break;
    }
    case "merge-customers": {
      // Une cadastros duplicados: OS, títulos e registros passam para o cadastro mantido e o duplicado é inativado
      // com o vínculo "mergedInto" (nada é apagado; a auditoria guarda o antes e o depois).
      requireAction(actor, "clientes.editar");
      const sourceId = String(command.recordId || ""), targetId = String(data.targetId || "");
      const customers = list(next.customers);
      const source = customers.find(item => item.id === sourceId), target = customers.find(item => item.id === targetId);
      if (!source || !target) throw new OperationError("Selecione os dois cadastros de cliente.", 404);
      if (sourceId === targetId) throw new OperationError("Escolha cadastros diferentes para unir.");
      if (/inativ/i.test(String(target.status || ""))) throw new OperationError("O cadastro mantido não pode estar inativo.");
      if (source.mergedInto) throw new OperationError("Este cadastro já foi unido a outro.", 409);
      const sourceNames = new Set([source.name, source.legalName, source.tradeName].map(value => String(value || "").trim()).filter(Boolean));
      let moved = 0;
      for (const order of list(next.serviceOrders)) {
        if (order.customerId === sourceId || (!order.customerId && sourceNames.has(String(order.client || "").trim()))) { order.customerId = targetId; order.client = target.name; moved++; }
      }
      for (const [moduleName, rows] of Object.entries(modules)) {
        if (["Auditoria", "Auditoria operacional", "Razão financeiro", "Livro de estoque"].includes(moduleName)) continue;
        for (const row of list(rows)) if (row.customerId === sourceId) { row.customerId = targetId; if (row.client) row.client = target.name; moved++; }
      }
      for (const field of ["phone", "whatsapp", "email", "doc", "address", "zipCode", "city", "street", "addressNumber", "neighborhood"]) if (!String(target[field] || "").trim() && String(source[field] || "").trim()) target[field] = source[field];
      source.status = "Inativo"; source.mergedInto = targetId; source.mergedAt = now; source.mergedBy = actor.username; source.changeReason = `Unido ao cadastro ${targetId}`;
      records.push({ id: operationId, name: `Clientes unidos • ${source.name} → ${target.name}`, sourceId, targetId, moved, createdAt: now, user: actor.username, module: "Clientes", action: "Cadastros unidos" });
      break;
    }
    case "period-close": {
      requireAction(actor, "financeiro.conciliar");
      const target = String(data.closedThrough || "");
      if (target && !/^\d{4}-(0[1-9]|1[0-2])$/.test(target)) throw new OperationError("Mês de fechamento inválido.");
      if (target && target >= new Date(now).toISOString().slice(0, 7)) throw new OperationError("Só é possível fechar meses já encerrados.");
      if (!target && String(data.reason || "").trim().length < 5) throw new OperationError("Informe o motivo da reabertura (ao menos 5 letras).");
      (next as { _periodCloseCommand?: boolean })._periodCloseCommand = true;
      modules[LOCK_MODULE] = [{ id: "fechamento", name: "Fechamento financeiro", closedThrough: target, updatedAt: now, updatedBy: actor.displayName || actor.username, reason: String(data.reason || "").slice(0, 200), history: [...list(modules[LOCK_MODULE]?.[0]?.history as ErpRecord[] | undefined), { closedThrough: target, at: now, by: actor.displayName || actor.username, reason: String(data.reason || "").slice(0, 200) }].slice(-24) }];
      break;
    }
    case "recurring": {
      // Contrato recorrente (manutenção, PMOC, locação): gera as parcelas a receber de uma vez,
      // com IDs estáveis por contrato. Repetir o comando não duplica parcelas já existentes.
      requireAction(actor, "financeiro.editar");
      const contractId = String(command.recordId || "").trim();
      if (!/^[A-Za-z0-9._-]{3,80}$/.test(contractId)) throw new OperationError("Informe o identificador do contrato (3 a 80 caracteres, sem espaços).");
      if(privatePlanReserved(list(modules[PRIVATE_PLAN_MODULE]),contractId))throw new OperationError("Identificador reservado por rascunho de plano privado. Confira o plano antes de gerar parcelas.",409);
      const customer = list(next.customers).find(item => item.id === data.customerId);
      if (!customer) throw new OperationError("Selecione um cliente cadastrado para o contrato.");
      let plan;
      try {
        plan = previewRecurringBilling({ reference: String(data.reference || ""), firstDue: String(data.firstDue || ""), endDate: String(data.endDate || ""), amountCents: Number(data.amountCents), intervalMonths: Number(data.intervalMonths), count: Number(data.count) });
      } catch (error) { throw new OperationError(error instanceof Error ? error.message : "Confira os dados do contrato."); }
      if (!plan.rows.length) throw new OperationError("Nenhuma parcela cabe na vigência informada.");
      const idFor = (number: number) => `FIN-CTR-${contractId}-${String(number).padStart(2, "0")}`;
      let created = 0;
      for (const row of plan.rows) {
        if (records.some(item => item.id === idFor(row.number))) continue;
        records.push({ id: idFor(row.number), name: `Conta a receber • ${plan.reference} • ${row.number}/${plan.rows.length}`, client: customer.name, customerId: customer.id, contractId, sourceType: "Contrato recorrente", category: String(data.category || "Contrato de manutenção").slice(0, 80), costCenter: data.costCenter ? String(data.costCenter).slice(0, 80) : undefined, transactionType: "Receber", status: "Em aberto", value: cash(row.amountCents), settledValue: 0, date: row.dueDate, dueDate: row.dueDate, competenceDate: row.dueDate, installmentNumber: row.number, installmentCount: plan.rows.length, createdAt: now, createdBy: actor.username });
        created++;
      }
      if (!created) throw new OperationError("As parcelas deste contrato já foram geradas.", 409);
      break;
    }
    case "reconcile": {
      requireAction(actor, "financeiro.conciliar");
      const movement = list(modules["Razão financeiro"]).find(item => item.id === data.movementId);
      if (!movement || movement.accountId !== data.accountId || !String(data.reference || "").trim()) throw new OperationError("Selecione movimento, conta e referência bancária.");
      if (records.some(item => item.movementId === movement.id)) throw new OperationError("Movimento já conciliado.");
      const evidence=data.bankEvidence;
      if(evidence!==undefined){
        const reference=bankReference(data.reference);
        if(!reference||!bankEvidenceMatches(evidence,movement)||data.date!==evidence.date)throw new OperationError("O lançamento não corresponde à evidência de extrato. Atualize e confira.",409);
        if(records.some(item=>item.accountId===movement.accountId&&String(item.reference??"").trim().toLowerCase()===reference.toLowerCase()))throw new OperationError("Referência bancária já conciliada nesta conta.",409);
        records.push({id:operationId,name:"Conciliação bancária",movementId:movement.id,accountId:movement.accountId,reference,date:evidence.date,bankEvidence:{date:evidence.date,amount:evidence.amount,source:"manual_statement_review"},createdAt:now,user:actor.username});
      }else{
        records.push({ id: operationId, name: "Conciliação bancária", movementId: movement.id, accountId: data.accountId, reference: data.reference, date: data.date || now.slice(0, 10), createdAt: now, user: actor.username });
      }
      break;
    }
  }
  const effectiveActor: Actor = command.action === "approval-decide"
    ? { ...actor, can: permission => actor.can(permission) || ["compras.editar","comercial.editar"].includes(permission) }
    : actor;
  const prepared = prepareOperationalState(state, next, effectiveActor, now, command.action==="pdv-sync-draft"?command.recordId:undefined);
  prepared._operations[command.idempotencyKey] = { fingerprint, createdAt: now, user: actor.username };
  return { state: prepared, replay: false };
}

/** Rows are independent records; all are written atomically with the compatibility snapshot. */
export function independentOperationalRows(companyId: string, state: ErpState, previous?: ErpState | null) {
  const result: { id: string; payload: ErpRecord }[] = [];
  const append = (module: string, records: ErpRecord[]) => records.forEach(record => {
    const oldRecords = module === "Clientes" ? list(previous?.customers) : module === "OS" ? list(previous?.serviceOrders) : list(previous?.moduleRecords?.[module]);
    if (previous?._erpLedgerVersion && same(oldRecords.find(item => item.id === record.id),record)) return;
    result.push({ id: `erp:${companyId}:${module}:${record.id}`, payload: { _erpEntity: true, companyId, module, record } });
  });
  append("Clientes", list(state.customers));
  append("OS", list(state.serviceOrders));
  for (const module of ["Financeiro", "Contas financeiras", "Razão financeiro", "Livro de estoque", "Produtos", "Compras", "Equipamentos", "Auditoria operacional", "Aprovações", "Central Fiscal", "Lembretes", "Vendas", COST_RATE_MODULE, ORDER_COST_MODULE, PROJECT_COST_MODULE, ACQUISITION_COST_MODULE, PRIVATE_PLAN_MODULE, PRIVATE_PLAN_REVIEW_MODULE, PRIVATE_PLAN_ACTIVATION_MODULE, PRIVATE_PLAN_LIFECYCLE_MODULE]) append(module, list(state.moduleRecords?.[module]));
  return result;
}
