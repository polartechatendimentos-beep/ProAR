"use client";
import { useMemo, useState } from "react";
import { MessageCircle, Repeat, Copy } from "lucide-react";
import { collectionCadence, type CadenceCustomer, type CadenceStage } from "@/lib/collection-cadence";
import { previewRecurringBilling } from "@/lib/automation-recurring-billing-preview";
import { CurrencyInput } from "@/components/CurrencyInput";
import { moneyToCents } from "@/lib/money-input";
import type { ErpRecord, OperationalCommand } from "@/lib/operational-ledger";

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const brDate = (iso: string) => iso.split("-").reverse().join("/");
const saoPauloToday = () => new Date(Date.now() - 3 * 60 * 60_000).toISOString().slice(0, 10);
const stageTone: Record<CadenceStage, string> = { "Lembrete D-3": "info", "Vence hoje": "warning", "Atraso D+3": "warning", "Atraso D+10": "danger", "Atraso D+30": "danger" };

/** Régua de cobrança: mensagens prontas por etapa; o envio é sempre feito pela pessoa, no WhatsApp. */
export function CollectionCadencePanel({ records, customers, companyName }: { records: ErpRecord[]; customers: CadenceCustomer[]; companyName: string }) {
  const today = saoPauloToday();
  const rows = useMemo(() => collectionCadence(records as never, customers, today, companyName || "nossa empresa"), [records, customers, today, companyName]);
  const [copied, setCopied] = useState("");
  const total = rows.reduce((sum, row) => sum + row.openValue, 0);
  const withoutPhone = rows.filter(row => !row.phone).length;
  return <section className="panel finance-titles-panel" aria-label="Régua de cobrança">
    <header><div><span className="section-kicker"><MessageCircle size={12}/> RÉGUA DE COBRANÇA</span><h3>Cobranças do dia</h3>
      <p>{rows.length ? `${rows.length} conta(s) a receber, ${money(total)} em aberto. Etapas: 3 dias antes, no vencimento e 3, 10 e 30 dias depois.` : "Nenhuma conta a receber nas etapas da régua hoje."}{withoutPhone ? ` ${withoutPhone} sem telefone no cadastro do cliente.` : ""}</p>
      <p><small>O botão abre o WhatsApp com a mensagem preenchida. Nada é enviado sem você confirmar.</small></p></div></header>
    {rows.length > 0 && <div className="w-full overflow-x-auto min-w-0 table-wrap"><table className="finance-titles-table"><thead><tr><th>Cliente</th><th>Etapa</th><th>Vencimento</th><th>Em aberto</th><th>Ação</th></tr></thead><tbody>
      {rows.map(row => <tr key={row.titleId}>
        <td><strong>{row.client}</strong><small>{row.titleId}</small></td>
        <td><span className={`status-pill ${stageTone[row.stage]}`}>{row.stage}</span></td>
        <td>{brDate(row.dueDate)}</td>
        <td>{money(row.openValue)}</td>
        <td>{row.whatsappUrl
          ? <a className="settle-button" href={row.whatsappUrl} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>
          : <span title="Cadastre o telefone ou WhatsApp do cliente">Sem telefone</span>}
          {" "}<button type="button" className="outline-btn" onClick={() => { void navigator.clipboard?.writeText(row.message).then(() => setCopied(row.titleId)).catch(() => setCopied("")); }} aria-label={`Copiar mensagem para ${row.client}`}><Copy size={14}/> {copied === row.titleId ? "Copiada" : "Copiar"}</button></td>
      </tr>)}
    </tbody></table></div>}
  </section>;
}

type RecurringForm = { contractId: string; customerId: string; reference: string; firstDue: string; endDate: string; amount: number; intervalMonths: number; count: number; category: string; costCenter: string };

/** Contrato recorrente: gera de uma vez as parcelas a receber, com ID estável por contrato. */
export function RecurringContractPanel({ customers, onOperation }: { customers: CadenceCustomer[]; onOperation: (command: OperationalCommand) => Promise<void> }) {
  const [form, setForm] = useState<RecurringForm>({ contractId: "", customerId: "", reference: "", firstDue: "", endDate: "", amount: 0, intervalMonths: 1, count: 12, category: "Contrato de manutenção", costCenter: "" });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const set = (patch: Partial<RecurringForm>) => setForm(previous => ({ ...previous, ...patch }));
  const preview = useMemo(() => {
    try { return { plan: previewRecurringBilling({ reference: form.reference, firstDue: form.firstDue, endDate: form.endDate, amountCents: moneyToCents(form.amount), intervalMonths: form.intervalMonths, count: form.count }), error: "" }; }
    catch (error) { return { plan: null, error: error instanceof Error ? error.message : "Confira os dados." }; }
  }, [form]);
  const ready = Boolean(preview.plan?.rows.length && form.customerId && /^[A-Za-z0-9._-]{3,80}$/.test(form.contractId));
  const generate = async () => {
    if (!ready || !preview.plan || busy) return;
    if (!window.confirm(`Gerar ${preview.plan.rows.length} parcela(s) de ${money(moneyToCents(form.amount) / 100)} para o contrato ${form.contractId}?`)) return;
    setBusy(true); setNotice("");
    try {
      await onOperation({ idempotencyKey: crypto.randomUUID(), action: "recurring", recordId: form.contractId, data: { customerId: form.customerId, reference: form.reference, firstDue: form.firstDue, endDate: form.endDate, amountCents: moneyToCents(form.amount), intervalMonths: form.intervalMonths, count: form.count, category: form.category, costCenter: form.costCenter || undefined } });
      setNotice(`${preview.plan.rows.length} parcela(s) geradas em Títulos.`);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Não foi possível gerar as parcelas."); }
    finally { setBusy(false); }
  };
  return <section className="panel finance-titles-panel" aria-label="Contrato recorrente">
    <header><div><span className="section-kicker"><Repeat size={12}/> CONTRATO RECORRENTE</span><h3>Gerar parcelas de contrato</h3>
      <p>Para manutenção mensal, PMOC ou locação: informe o contrato uma vez e as contas a receber são criadas com vencimento, competência e número da parcela. Repetir o mesmo contrato não duplica parcelas.</p></div></header>
    <div className="os-form-grid">
      <label>Identificador do contrato<input value={form.contractId} onChange={event => set({ contractId: event.target.value.trim().toUpperCase() })} placeholder="CTR-2027-001"/></label>
      <label>Cliente<select value={form.customerId} onChange={event => set({ customerId: event.target.value })}><option value="">Selecione</option>{customers.filter(row => row.id).map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
      <label>Referência na cobrança<input value={form.reference} maxLength={100} onChange={event => set({ reference: event.target.value })} placeholder="PMOC 2027 – Unidade Centro"/></label>
      <label>Primeiro vencimento<input type="date" value={form.firstDue} onChange={event => set({ firstDue: event.target.value })}/></label>
      <label>Fim da vigência<input type="date" value={form.endDate} onChange={event => set({ endDate: event.target.value })}/></label>
      <label>Valor da parcela<CurrencyInput value={form.amount} onValueChange={value => set({ amount: value })}/></label>
      <label>Periodicidade<select value={form.intervalMonths} onChange={event => set({ intervalMonths: Number(event.target.value) })}><option value={1}>Mensal</option><option value={2}>Bimestral</option><option value={3}>Trimestral</option><option value={6}>Semestral</option><option value={12}>Anual</option></select></label>
      <label>Quantidade de parcelas (até 12)<input type="number" min={1} max={12} value={form.count} onChange={event => set({ count: Number(event.target.value) })}/></label>
      <label>Categoria<input value={form.category} maxLength={80} onChange={event => set({ category: event.target.value })}/></label>
      <label>Centro de custo (opcional)<input value={form.costCenter} maxLength={80} onChange={event => set({ costCenter: event.target.value })}/></label>
    </div>
    {preview.plan ? <p>{preview.plan.rows.length} parcela(s): {preview.plan.rows.map(row => brDate(row.dueDate)).join(", ")}. Total {money(preview.plan.totalCents / 100)}.{preview.plan.truncated ? " Algumas parcelas ficaram fora da vigência." : ""}</p> : form.reference || form.firstDue ? <p role="alert">{preview.error}</p> : null}
    <button type="button" className="settle-button" disabled={!ready || busy} onClick={() => void generate()}>{busy ? "Gerando…" : "Gerar parcelas"}</button>
    {notice && <p role="status">{notice}</p>}
  </section>;
}
