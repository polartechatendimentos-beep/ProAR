// Item 37: aprovação do orçamento pelo cliente por link público (aceite com nome, data e versão do orçamento).
import { createHash } from "node:crypto";
import { budgetOptionsOf, hasBudgetOptions, recommendedBudgetOption, type BudgetTierId } from "./budget-options.ts";

type R = Record<string, unknown>;
export type BudgetDecision = { decision: "Aprovado" | "Recusado"; name: string; comment?: string; at: string; version: string; optionId?: BudgetTierId; optionLabel?: string; optionTotal?: number };
export type BudgetLinkItem = { description: string; quantity: number; unitValue: number; total: number };
export type BudgetLinkOption = { id: BudgetTierId; label: string; title?: string; description?: string; items: BudgetLinkItem[]; total: number };
export type BudgetLinkPayload = {
  token: string; companyId: string; budgetId: string; version: string; companyName: string; companyPhone?: string;
  client: string; reference?: string; validUntil?: string; createdAt?: string; total: number; discount?: number; notes?: string;
  items: BudgetLinkItem[];
  /** Presente quando a empresa ofereceu opções (Bom, Melhor, Ótimo): o cliente aprova escolhendo uma. */
  options?: BudgetLinkOption[]; recommendedOption?: BudgetTierId;
  decision?: BudgetDecision;
};

const safe = (value: unknown, fallback: string) => String(value || fallback).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 120) || fallback;
export const budgetLinkId = (companyId: unknown, budgetId: unknown) => `budgetlink-${safe(companyId, "company")}-${safe(budgetId, "budget")}`;
const money = (value: unknown) => Math.round((Number(value) || 0) * 100) / 100;

/** Versão = itens + total + validade: se o orçamento mudar depois do aceite, o aceite antigo não vale para a versão nova. */
export function budgetVersion(budget: R) {
  const pick = (list: unknown) => (Array.isArray(list) ? list as R[] : []).map(item => [item.description, item.quantity, item.unitValue]);
  // Com opções, a versão vem das opções (e não dos itens principais, que mudam quando a escolha do cliente é aplicada).
  // Sem opções, o cálculo é o mesmo de antes, para não invalidar aceites antigos.
  const base: unknown[] = hasBudgetOptions(budget)
    ? ["opcoes", budgetOptionsOf(budget).map(option => [option.id, option.title || "", option.description || "", pick(option.items), option.value]), budget.endDate || ""]
    : [pick(budget.purchaseItems), money(budget.value), budget.endDate || ""];
  return createHash("sha256").update(JSON.stringify(base)).digest("hex").slice(0, 16);
}

const linkItems = (list: unknown): BudgetLinkItem[] => (Array.isArray(list) ? list as R[] : []).filter(item => item.kind !== "Custo adicional").slice(0, 200).map(item => {
  const quantity = Number(item.quantity) || 1, unitValue = money(item.unitValue);
  return { description: String(item.description || item.name || "Item").slice(0, 200), quantity, unitValue, total: money(quantity * unitValue * (1 - (Number(item.discountPercent) || 0) / 100)) };
});

export function budgetLinkPayload(budget: R, company: { id: string; name: string; phone?: string }, token: string, previous?: BudgetLinkPayload | null): BudgetLinkPayload {
  const version = budgetVersion(budget);
  const items = linkItems(budget.purchaseItems);
  const options = hasBudgetOptions(budget) ? budgetOptionsOf(budget).map(option => ({ id: option.id, label: option.label, ...(option.title ? { title: option.title } : {}), ...(option.description ? { description: option.description } : {}), items: linkItems(option.items), total: option.value })) : undefined;
  return {
    token, companyId: company.id, budgetId: String(budget.id || ""), version, companyName: company.name.slice(0, 120), companyPhone: company.phone,
    client: String(budget.client || "Cliente").slice(0, 160), reference: budget.reference ? String(budget.reference).slice(0, 120) : undefined,
    validUntil: /^\d{4}-\d{2}-\d{2}$/.test(String(budget.endDate || "")) ? String(budget.endDate) : undefined, createdAt: String(budget.date || budget.createdAt || "").slice(0, 10) || undefined,
    total: money(budget.value), discount: money(budget.discount) || undefined, notes: budget.notes ? String(budget.notes).slice(0, 1000) : undefined, items,
    ...(options ? { options, recommendedOption: recommendedBudgetOption(budget) } : {}),
    decision: previous?.decision?.version === version ? previous.decision : undefined,
  };
}

export function decideBudget(payload: BudgetLinkPayload, input: { decision?: unknown; name?: unknown; comment?: unknown; option?: unknown }, todayIso: string, nowIso: string): BudgetLinkPayload {
  if (payload.decision) throw new Error(`Este orçamento já foi ${payload.decision.decision === "Aprovado" ? "aprovado" : "recusado"} em ${payload.decision.at.slice(0, 10).split("-").reverse().join("/")}.`);
  if (payload.validUntil && payload.validUntil < todayIso) throw new Error("Este orçamento passou da validade. Peça uma versão atualizada à empresa.");
  const decision = input.decision === "Aprovado" || input.decision === "Recusado" ? input.decision : null;
  if (!decision) throw new Error("Escolha aprovar ou recusar.");
  const name = String(input.name || "").replace(/\s+/g, " ").trim();
  if (name.length < 3 || name.length > 120) throw new Error("Informe o nome de quem está respondendo.");
  const comment = String(input.comment || "").trim().slice(0, 500) || undefined;
  const option = decision === "Aprovado" && payload.options?.length ? payload.options.find(item => item.id === input.option) : undefined;
  if (decision === "Aprovado" && payload.options?.length && !option) throw new Error("Escolha uma das opções do orçamento antes de aprovar.");
  return { ...payload, decision: { decision, name, comment, at: nowIso, version: payload.version, ...(option ? { optionId: option.id, optionLabel: option.label, optionTotal: option.total } : {}) } };
}
