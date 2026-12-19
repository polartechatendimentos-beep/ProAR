import { jsPDF } from "jspdf";
import type { chatBudgetPreviews } from "./chatdesk-actions";

type Budget = ReturnType<typeof chatBudgetPreviews>[number];
const money = (value: number) => "R$ " + value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function budgetPdf(budget: Budget, customer: string) {
  if (budget.scopeComplete === false) throw new Error("Corrija o escopo incompleto antes de gerar o PDF.");
  const pdf = new jsPDF({ format: "a4", unit: "mm" });
  let y = 20;
  function write(value: string, size = 11) {
    pdf.setFontSize(size);
    for (const line of pdf.splitTextToSize(value, 174) as string[]) {
      if (y > 277) { pdf.addPage(); y = 20; }
      pdf.text(line, 18, y);
      y += size > 12 ? 8 : 5;
    }
    y += 2;
  }
  write("Orçamento " + budget.id, 17);
  if (budget.alternativeToBudgetId) write("Alternativa ao orçamento " + budget.alternativeToBudgetId);
  if (budget.reference) write(budget.reference);
  write("Cliente: " + customer);
  if (budget.validUntil) write("Válido até " + budget.validUntil.split("-").reverse().join("/"));
  write("Escopo", 13);
  function writeItem(item: Budget["scope"][number]) {
    const quantity = item.quantity === null ? "" : item.quantity + (item.unit ? " " + item.unit : "") + " × ";
    const unitPrice = item.unitValue === null ? "" : "  |  " + money(item.unitValue) + " por unidade";
    const discount = item.discountPercent ? "  |  Desconto: " + item.discountPercent.toLocaleString("pt-BR", { maximumFractionDigits: 4 }) + "%" : "";
    write(quantity + item.description + unitPrice + discount);
  }
  for (const item of budget.scope.filter(item => !item.optional)) writeItem(item);
  const optional = budget.scope.filter(item => item.optional);
  if (optional.length) {
    write("Serviços opcionais (fora do total)", 13);
    for (const item of optional) writeItem(item);
  }
  write("Condições de pagamento", 13);
  if (budget.discount) write("Desconto geral: " + money(budget.discount));
  write((budget.paymentMethod ? budget.paymentMethod + " · " : "Valor registrado: ") + money(budget.total));
  if (budget.installments.length) {
    const first = budget.installments[0];
    const options = budget.installments.every(value => value === first)
      ? budget.installments.length + " × " + money(first / 100)
      : budget.installments.map(value => money(value / 100)).join(" + ");
    write(options);
    write("Total parcelado: " + money(budget.installments.reduce((sum, value) => sum + value, 0) / 100));
  }
  return pdf.output("arraybuffer");
}
