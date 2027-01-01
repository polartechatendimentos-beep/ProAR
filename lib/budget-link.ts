// Item 37: aprovação do orçamento pelo cliente por link público (aceite com nome, data e versão do orçamento).
import { createHash } from "node:crypto";
import {hasPendingBudgetOptions} from "./budget-option-comparison.ts";

type R = Record<string, unknown>;
export type BudgetDecision = { decision: "Aprovado" | "Recusado"; name: string; comment?: string; at: string; version: string; openWorkOrder?:true };
export type BudgetLinkPayload = {
  token: string; companyId: string; budgetId: string; version: string; companyName: string; companyPhone?: string;
  client: string; reference?: string; validUntil?: string; createdAt?: string; total: number; discount?: number; notes?: string;
  items: { description: string; quantity: number; unitValue: number; total: number }[];
  revision?: number; paymentMethod?: string; surcharge?: number; otherCharges?:number; companyCnpj?: string;
  decision?: BudgetDecision;
};

const safe = (value: unknown, fallback: string) => String(value || fallback).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 120) || fallback;
export const budgetLinkId = (companyId: unknown, budgetId: unknown) => `budgetlink-${safe(companyId, "company")}-${safe(budgetId, "budget")}`;
const money = (value: unknown) => Math.round((Number(value) || 0) * 100) / 100;

/** Bind every commercial term and explicit customer/unit to this snapshot.
 * Legacy version hashes intentionally require republishing before new approvals. */
export function budgetVersion(budget: R) {
  const items = (Array.isArray(budget.purchaseItems) ? budget.purchaseItems as R[] : []).map(item => [item.productId??item.id??"",item.kind??"",item.description??item.name??"",item.quantity,item.unitOfMeasure??"",item.unitValue,item.discountPercent??0]);
  return "v2-"+createHash("sha256").update(JSON.stringify([String(budget.id??""),budget.customerId??"",budget.client??"",budget.structureId??"",budget.unitId??"",budget.unit??"",budget.sectorId??"",budget.roomId??"",budget.reference??"",budget.budgetPriceTable??"",items,money(budget.value),money(budget.discount),money(budget.surcharge),budget.paymentMethod??"",budget.description??"",budget.notes??"",budget.endDate??""])).digest("hex").slice(0,32);
}
export function currentPublicBudget(budgets:readonly R[],customers:readonly R[],id:string,today:string,readConverted=false){
  const rows=budgets.filter(row=>row.id===id);
  if(rows.length!==1)throw Error("Orçamento não encontrado de forma única.");
  const row=rows[0];if(hasPendingBudgetOptions(row))throw Error("As alternativas ainda estão em rascunho. Confirme a proposta antes de gerar o link.");
  const customer=customers.filter(c=>c.id===row.customerId&&typeof c.id==="string"&&c.id);
  if(customer.length!==1||!/^ativ[oa]$/i.test(String(customer[0].status??"").trim()))throw Error("Confirme o cadastro vinculado ao orçamento.");
  if(!["Em elaboração","Enviado","Aguardando retorno","Em negociação","Aprovado",...(readConverted?["Convertido em OS"]:[])].includes(String(row.status??""))||row.approvalRequired===true&&row.approvalStatus!=="Aprovado")throw Error("Orçamento indisponível ou aguardando aprovação interna.");
  const validUntil=String(row.endDate??"");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(validUntil)||!Number.isFinite(Date.parse(validUntil+"T00:00:00Z"))||new Date(validUntil+"T00:00:00Z").toISOString().slice(0,10)!==validUntil||validUntil<today)throw Error("Confirme a validade do orçamento.");
  if(typeof row.value!=="number"||!Number.isFinite(row.value)||row.value<=0||!Array.isArray(row.purchaseItems)||!row.purchaseItems.length||row.purchaseItems.length>200)throw Error("Confira os itens e o total do orçamento.");
  for(const item of row.purchaseItems){if(!item||typeof item!=="object"||typeof item.description!=="string"||!item.description.trim()||typeof item.quantity!=="number"||!Number.isFinite(item.quantity)||item.quantity<=0||typeof item.unitValue!=="number"||!Number.isFinite(item.unitValue)||item.unitValue<0||item.discountPercent!==undefined&&(typeof item.discountPercent!=="number"||!Number.isFinite(item.discountPercent)||item.discountPercent<0||item.discountPercent>100))throw Error("Confira os itens do orçamento.");}
  const adjustments=[row.discount??0,row.surcharge??0];
  if(adjustments.some(v=>typeof v!=="number"||!Number.isFinite(v)||v<0))throw Error("Confira desconto e acréscimo.");
  const subtotal=row.purchaseItems.reduce((sum,item)=>sum+item.quantity*item.unitValue*(1-(item.discountPercent??0)/100),0);
  const total=money(subtotal-Number(adjustments[0])+Number(adjustments[1]));
  if(!Number.isFinite(total)||Math.abs(total-money(row.value))>0.005)throw Error("O total não corresponde aos itens e ajustes do orçamento.");
  return row;
}
export function checkBudgetSnapshot(payload:BudgetLinkPayload,row:R,seenVersion?:unknown){
  const version=budgetVersion(row);
  if(payload.budgetId!==row.id||payload.version!==version||seenVersion!==undefined&&seenVersion!==version)throw Error("O orçamento foi alterado. Solicite o link atualizado antes de responder.");
  return version;
}
export function budgetLinkPayload(budget: R, company: { id: string; name: string; phone?: string; cnpj?:string }, token: string, previous?: BudgetLinkPayload | null): BudgetLinkPayload {
  const version = budgetVersion(budget);
  const items = (Array.isArray(budget.purchaseItems) ? budget.purchaseItems as R[] : []).filter(item=>item.kind!=="Custo adicional").slice(0, 200).map(item => {
    const quantity = Number(item.quantity) || 1, unitValue = money(item.unitValue);
    return { description: String(item.description || item.name || "Item").slice(0, 200), quantity, unitValue, total: money(quantity * unitValue * (1 - (Number(item.discountPercent) || 0) / 100)) };
  });
  // Keep internal cost lines private. Disclose only aggregate residual required
  // to reconcile the customer-facing total, not internal descriptions or unit costs.
  const otherCharges=money(money(budget.value)+money(budget.discount)-money(budget.surcharge)-items.reduce((sum,item)=>sum+item.total,0));
  return {
    token, companyId: company.id, budgetId: String(budget.id || ""), version, companyName: company.name.slice(0, 120), companyPhone: company.phone, companyCnpj:company.cnpj, revision:(previous?.revision??0)+1,
    client: String(budget.client || "Cliente").slice(0, 160), reference: budget.reference ? String(budget.reference).slice(0, 120) : undefined,
    validUntil: /^\d{4}-\d{2}-\d{2}$/.test(String(budget.endDate || "")) ? String(budget.endDate) : undefined, createdAt: String(budget.date || budget.createdAt || "").slice(0, 10) || undefined,
    total: money(budget.value), discount: money(budget.discount) || undefined, surcharge:money(budget.surcharge)||undefined,otherCharges:otherCharges>0?otherCharges:undefined,paymentMethod:typeof budget.paymentMethod==="string"?budget.paymentMethod.slice(0,80):undefined, notes: budget.notes ? String(budget.notes).slice(0, 1000) : undefined, items,
    decision: previous?.companyId===company.id&&previous.budgetId===String(budget.id)&&previous.decision?.version===version?previous.decision:undefined,
  };
}

export function decideBudget(payload: BudgetLinkPayload, input: { decision?: unknown; name?: unknown; comment?: unknown; authorizeWorkOrder?:unknown }, todayIso: string, nowIso: string): BudgetLinkPayload {
  if (payload.decision) throw new Error(`Este orçamento já foi ${payload.decision.decision === "Aprovado" ? "aprovado" : "recusado"} em ${payload.decision.at.slice(0, 10).split("-").reverse().join("/")}.`);
  if (payload.validUntil && payload.validUntil < todayIso) throw new Error("Este orçamento passou da validade. Peça uma versão atualizada à empresa.");
  const decision = input.decision === "Aprovado" || input.decision === "Recusado" ? input.decision : null;
  if (!decision) throw new Error("Escolha aprovar ou recusar.");
  const name = String(input.name || "").replace(/\s+/g, " ").trim();
  if (name.length < 3 || name.length > 120) throw new Error("Informe o nome de quem está respondendo.");
  const comment = String(input.comment || "").trim().slice(0, 500) || undefined;
  return { ...payload, revision:(payload.revision??0)+1,decision: { decision, name, comment, at: nowIso, version: payload.version,...(decision==="Aprovado"&&input.authorizeWorkOrder===true?{openWorkOrder:true as const}:{}) } };
}
