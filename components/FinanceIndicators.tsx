"use client";
import { averagePaymentTerms, breakEven } from "@/lib/finance-indicators";

type R = Record<string, unknown>;
const brl = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const month = (key: string) => key.split("-").reverse().join("/");

export default function FinanceIndicators({ records, today }: { records: R[]; today: string }) {
  const now = new Date(`${today}T12:00:00Z`);
  const terms = averagePaymentTerms(records, now);
  const be = breakEven(records, now);
  return <section className="finance-indicators">
    <article><small>PRAZO MÉDIO DE RECEBIMENTO</small><b>{terms.receive ? `${terms.receive.days} dias` : "—"}</b><span>{terms.receive ? `${terms.receive.count} baixa(s) nos últimos 180 dias` : "Sem recebimentos no período"}</span></article>
    <article><small>PRAZO MÉDIO DE PAGAMENTO</small><b>{terms.pay ? `${terms.pay.days} dias` : "—"}</b><span>{terms.pay ? `${terms.pay.count} pagamento(s) nos últimos 180 dias` : "Sem pagamentos no período"}</span></article>
    <article data-tone={terms.gap !== null && terms.gap > 0 ? "amber" : undefined}><small>DIFERENÇA</small><b>{terms.gap === null ? "—" : `${terms.gap > 0 ? "+" : ""}${terms.gap} dias`}</b><span>{terms.gap === null ? "Precisa de recebimentos e pagamentos" : terms.gap > 0 ? "Você recebe depois de pagar: o caixa financia a diferença" : "Você recebe antes de pagar"}</span></article>
    <article><small>PONTO DE EQUILÍBRIO (ESTIMADO)</small><b>{be.breakEven !== null ? `${brl(be.breakEven)}/mês` : "—"}</b><span>{be.revenue > 0 ? `Média de ${month(be.months[0])} a ${month(be.months[be.months.length - 1])}: receita ${brl(be.revenue)}, despesas fixas ${brl(be.fixed)}, variáveis ${be.variableShare?.toLocaleString("pt-BR")}% da receita` : "Sem receitas recebidas nos últimos meses fechados"}</span><em>Variáveis: categorias de compra, material, produto, comissão, imposto, frete e combustível. O resto conta como fixo.</em></article>
  </section>;
}
