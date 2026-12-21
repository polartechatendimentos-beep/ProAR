// Orçamento com opções: a empresa monta até três níveis (Bom, Melhor, Ótimo) e o cliente escolhe um no link.
// O registro continua com purchaseItems/value apontando para a opção recomendada (ou a escolhida),
// para que funil, conversão em venda/OS e relatórios sigam funcionando sem saber das opções.

type R = Record<string, unknown>;

export type BudgetTierId = "bom" | "melhor" | "otimo";
export const BUDGET_TIERS: readonly { id: BudgetTierId; label: string }[] = [
  { id: "bom", label: "Bom" },
  { id: "melhor", label: "Melhor" },
  { id: "otimo", label: "Ótimo" },
];
export const DEFAULT_RECOMMENDED_TIER: BudgetTierId = "melhor";

export type BudgetTierDraft<Item extends R = R> = { id: BudgetTierId; label: string; title: string; description: string; items: Item[] };
export type BudgetOption<Item extends R = R> = { id: BudgetTierId; label: string; title?: string; description?: string; items: Item[]; subtotal: number; value: number };

const money = (value: unknown) => Math.round((Number(value) || 0) * 100) / 100;
const isTierId = (value: unknown): value is BudgetTierId => BUDGET_TIERS.some(tier => tier.id === value);

export const budgetOptionItemTotal = (item: R) =>
  (Number(item.quantity) || 0) * (Number(item.unitValue) || 0) * (1 - Math.min(100, Math.max(0, Number(item.discountPercent) || 0)) / 100);

export function emptyTierDrafts<Item extends R = R>(): BudgetTierDraft<Item>[] {
  return BUDGET_TIERS.map(tier => ({ id: tier.id, label: tier.label, title: "", description: "", items: [] as Item[] }));
}

/** Rascunhos do editor a partir do que está salvo no orçamento (opções que faltarem voltam vazias). */
export function tierDraftsFromRecord<Item extends R = R>(record: R): BudgetTierDraft<Item>[] {
  const saved = budgetOptionsOf<Item>(record);
  return emptyTierDrafts<Item>().map(draft => {
    const option = saved.find(item => item.id === draft.id);
    return option ? { ...draft, title: option.title || "", description: option.description || "", items: option.items.map(item => ({ ...item })) } : draft;
  });
}

/** Calcula as opções a salvar. Opções sem itens ficam de fora; desconto e acréscimo gerais valem para cada opção. */
export function buildBudgetOptions<Item extends R>(drafts: BudgetTierDraft<Item>[], discount: number, surcharge: number): BudgetOption<Item>[] {
  return drafts.filter(draft => isTierId(draft.id) && draft.items.length > 0).map(draft => {
    const subtotal = money(draft.items.reduce((sum, item) => sum + budgetOptionItemTotal(item), 0));
    const title = draft.title.trim().slice(0, 120), description = draft.description.trim().slice(0, 500);
    return {
      id: draft.id, label: BUDGET_TIERS.find(tier => tier.id === draft.id)!.label,
      ...(title ? { title } : {}), ...(description ? { description } : {}),
      items: draft.items, subtotal, value: money(Math.max(0, subtotal - (Number(discount) || 0) + (Number(surcharge) || 0))),
    };
  });
}

/** Mensagem de erro para o editor, ou null quando as opções podem ser salvas. */
export function budgetOptionsProblem(options: BudgetOption[]): string | null {
  if (options.length < 2) return "Para oferecer opções, monte pelo menos duas (por exemplo Bom e Melhor). Ou desligue as opções.";
  const totals = options.map(option => option.value);
  if (new Set(totals).size < totals.length) return "Duas opções estão com o mesmo total. Ajuste os itens para o cliente ver a diferença.";
  return null;
}

/** Opções salvas no orçamento, já validadas (registros antigos sem opções devolvem lista vazia). */
export function budgetOptionsOf<Item extends R = R>(record: R): BudgetOption<Item>[] {
  const raw = Array.isArray(record.quoteOptions) ? record.quoteOptions as R[] : [];
  const seen = new Set<string>();
  return raw.filter(option => isTierId(option.id) && Array.isArray(option.items) && !seen.has(String(option.id)) && seen.add(String(option.id)))
    .map(option => ({
      id: option.id as BudgetTierId, label: BUDGET_TIERS.find(tier => tier.id === option.id)!.label,
      ...(option.title ? { title: String(option.title).slice(0, 120) } : {}), ...(option.description ? { description: String(option.description).slice(0, 500) } : {}),
      items: option.items as Item[], subtotal: money(option.subtotal), value: money(option.value),
    }))
    .sort((a, b) => BUDGET_TIERS.findIndex(tier => tier.id === a.id) - BUDGET_TIERS.findIndex(tier => tier.id === b.id));
}

export const hasBudgetOptions = (record: R) => budgetOptionsOf(record).length >= 2;

/** Opção recomendada válida: a marcada pela empresa, senão "Melhor", senão a primeira. */
export function recommendedBudgetOption(record: R): BudgetTierId | undefined {
  const options = budgetOptionsOf(record);
  if (!options.length) return undefined;
  const wanted = record.recommendedOption;
  if (options.some(option => option.id === wanted)) return wanted as BudgetTierId;
  return options.some(option => option.id === DEFAULT_RECOMMENDED_TIER) ? DEFAULT_RECOMMENDED_TIER : options[0].id;
}

/** Orçamento com opções que ainda espera a escolha do cliente: não deve virar venda ou OS antes disso. */
export const budgetAwaitsOptionChoice = (record: R) => hasBudgetOptions(record) && !budgetOptionsOf(record).some(option => option.id === record.chosenOption);

/**
 * Coloca os itens e o total da opção escolhida (ou, sem escolha, da recomendada) no orçamento.
 * Com optionId, marca a escolha; sem ele, mantém uma escolha anterior que ainda exista.
 */
export function applyBudgetOption<T extends R>(record: T, optionId?: string): T {
  const options = budgetOptionsOf(record);
  if (!options.length) return record;
  const chosen = optionId ?? (options.some(option => option.id === record.chosenOption) ? String(record.chosenOption) : undefined);
  const target = options.find(option => option.id === (chosen ?? recommendedBudgetOption(record)));
  if (optionId && !target) throw new Error("Opção do orçamento não encontrada.");
  if (!target) return record;
  return { ...record, purchaseItems: target.items, subtotal: target.subtotal, value: target.value, chosenOption: chosen && target.id === chosen ? target.id : undefined };
}

/** Texto curto para listas: "Bom R$ 1.200,00 • Melhor R$ 1.800,00 • Ótimo R$ 2.600,00". */
export function budgetOptionsSummary(record: R) {
  return budgetOptionsOf(record).map(option => `${option.label} ${option.value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`).join(" • ");
}
