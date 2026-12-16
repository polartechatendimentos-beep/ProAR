// Itens 205 (alerta de desconto/margem no orçamento) e 203 (simulação de parcelas).
type Item = { quantity: number; unitValue: number; discountPercent?: number; productId?: string; kind?: string };
type Product = { id?: string; averageCost?: unknown; cost?: unknown };
const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const round2 = (v: number) => Math.round(v * 100) / 100;

export const DEFAULT_BUDGET_DISCOUNT_ALERT = 10;

/** Desconto total sobre o preço de tabela e margem sobre o custo médio dos produtos. */
export function budgetDiscountCheck(cart: Item[], catalog: Product[], generalDiscount: number, surcharge: number, limitPercent?: number) {
  const gross = cart.reduce((sum, item) => sum + Math.max(0, n(item.quantity)) * Math.max(0, n(item.unitValue)), 0);
  const lines = cart.reduce((sum, item) => sum + Math.max(0, n(item.quantity)) * Math.max(0, n(item.unitValue)) * (1 - Math.min(100, Math.max(0, n(item.discountPercent))) / 100), 0);
  const total = Math.max(0, lines - Math.max(0, n(generalDiscount)) + Math.max(0, n(surcharge)));
  const discountValue = Math.max(0, gross - lines + Math.max(0, n(generalDiscount)));
  const discountPercent = gross > 0 ? round2(discountValue / gross * 100) : 0;
  const byId = new Map(catalog.map(product => [String(product.id || ""), product]));
  let cost = 0, missingCost = 0;
  for (const item of cart) {
    if (item.kind !== "Produto") continue;
    const product = item.productId ? byId.get(item.productId) : undefined;
    const unit = n(product?.averageCost) || n(product?.cost);
    if (!unit) { missingCost++; continue; }
    cost += unit * Math.max(0, n(item.quantity));
  }
  const limit = Number.isFinite(Number(limitPercent)) && Number(limitPercent) > 0 ? Number(limitPercent) : DEFAULT_BUDGET_DISCOUNT_ALERT;
  const margin = total > 0 && cost > 0 ? round2((total - cost) / total * 100) : null;
  const warnings: { tone: "red" | "amber"; text: string }[] = [];
  if (cost > 0 && total < cost) warnings.push({ tone: "red", text: `O total (${brl(total)}) fica abaixo do custo dos produtos (${brl(cost)}).` });
  if (discountPercent > limit) warnings.push({ tone: "amber", text: `Desconto de ${discountPercent.toLocaleString("pt-BR")}% passa do limite de ${limit.toLocaleString("pt-BR")}%${limitPercent ? " do cliente" : " (padrão)"}.` });
  return { gross: round2(gross), total: round2(total), discountValue: round2(discountValue), discountPercent, cost: round2(cost), margin, missingCost, limit, warnings };
}

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Parcela pela tabela Price; juros 0 = divisão simples. Centavos residuais vão para a 1ª parcela. */
export function installmentPlan(total: number, installments: number, monthlyRatePercent = 0) {
  const count = Math.max(1, Math.min(48, Math.trunc(n(installments)) || 1));
  const rate = Math.max(0, Math.min(20, n(monthlyRatePercent))) / 100;
  const amount = Math.max(0, n(total));
  if (!amount) return { count, value: 0, total: 0, interest: 0, first: 0 };
  const raw = rate ? amount * rate / (1 - Math.pow(1 + rate, -count)) : amount / count;
  const value = Math.floor(raw * 100) / 100;
  const planned = rate ? round2(value * count) : amount;
  const first = round2(planned - value * (count - 1));
  return { count, value, first, total: round2(planned), interest: round2(planned - amount) };
}

export function installmentText(plan: ReturnType<typeof installmentPlan>, rate: number) {
  if (!plan.total) return "";
  const each = plan.first !== plan.value ? `1ª de ${brl(plan.first)} e ${plan.count - 1}x de ${brl(plan.value)}` : `${plan.count}x de ${brl(plan.value)}`;
  return `Condição de pagamento: ${each}${rate > 0 ? ` (juros de ${rate.toLocaleString("pt-BR")}% a.m., total ${brl(plan.total)})` : " sem juros"}.`;
}
