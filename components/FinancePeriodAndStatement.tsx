"use client";
import { useState } from "react";
import { FileText, Lock, LockOpen } from "lucide-react";
import { closedThrough } from "@/lib/financial-lock";
import { customerStatementHtml } from "@/lib/customer-statement";
import type { OperationalCommand } from "@/lib/operational-ledger";

type R = Record<string, unknown>;
const monthLabel = (month: string) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });

/** Itens 244 (fechamento do período) e 228 (extrato do cliente). */
export function FinancePeriodAndStatement({ modules, records, customers, companyName, today, onOperation }: { modules: Record<string, R[]>; records: R[]; customers: { id?: string; name: string }[]; companyName: string; today: string; onOperation: (command: OperationalCommand) => Promise<void> }) {
  const closed = closedThrough(modules);
  const months = Array.from({ length: 12 }, (_, index) => { const d = new Date(`${today.slice(0, 7)}-15T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() - index - 1); return d.toISOString().slice(0, 7); });
  const [target, setTarget] = useState(months[0]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [customer, setCustomer] = useState("");
  const run = async (data: R, done: string) => {
    setBusy(true); setNotice("");
    try { await onOperation({ idempotencyKey: crypto.randomUUID(), action: "period-close", recordId: "fechamento", data }); setNotice(done); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Não foi possível atualizar o fechamento."); }
    finally { setBusy(false); }
  };
  const history = (modules["Fechamento financeiro"]?.[0]?.history as R[] | undefined) || [];
  const clientNames = [...new Set([...customers.map(item => item.name), ...records.filter(row => row.transactionType !== "Pagar").map(row => String(row.client || ""))].filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const openStatement = () => {
    const found = customers.find(item => item.name === customer) ?? { name: customer };
    const win = window.open("", "_blank", "width=900,height=900");
    if (!win) { window.alert("Permita pop-ups para abrir o extrato."); return; }
    win.document.open(); win.document.write(customerStatementHtml({ company: companyName, customer: found, records, todayIso: today })); win.document.close();
  };
  return <div className="finance-period-grid">
    <section className="panel erp-card finance-period-close" aria-label="Fechamento do período">
      <h3>{closed ? <Lock size={16}/> : <LockOpen size={16}/>} Fechamento do período</h3>
      <p>{closed ? <>Fechado até <b>{monthLabel(closed)}</b>. Lançamentos, alterações de valor e datas e baixas até esse mês ficam bloqueados.</> : "Nenhum mês fechado. Feche os meses já conferidos com o contador para que ninguém altere o passado."}</p>
      <div className="finance-period-actions">
        <label>Fechar até<select value={target} onChange={event => setTarget(event.target.value)}>{months.map(month => <option key={month} value={month}>{monthLabel(month)}</option>)}</select></label>
        <button type="button" className="primary-btn" disabled={busy || (closed !== "" && target <= closed)} onClick={() => { if (window.confirm(`Fechar o financeiro até ${monthLabel(target)}? Depois disso só é possível alterar reabrindo, com motivo.`)) void run({ closedThrough: target }, `Financeiro fechado até ${monthLabel(target)}.`); }}><Lock size={15}/> Fechar período</button>
        {closed && <button type="button" className="outline-btn" disabled={busy} onClick={() => { const reason = window.prompt("Motivo da reabertura (ex.: ajuste pedido pelo contador):"); if (reason && reason.trim().length >= 5) void run({ closedThrough: "", reason: reason.trim() }, "Período reaberto."); }}><LockOpen size={15}/> Reabrir</button>}
      </div>
      {history.length > 0 && <small className="table-description">Último: {String(history.at(-1)?.closedThrough || "reaberto")} por {String(history.at(-1)?.by || "")} em {String(history.at(-1)?.at || "").slice(0, 10).split("-").reverse().join("/")}{history.at(-1)?.reason ? ` (${String(history.at(-1)?.reason)})` : ""}</small>}
      {notice && <p className="sync-note" role="status">{notice}</p>}
    </section>
    <section className="panel erp-card" aria-label="Extrato do cliente">
      <h3><FileText size={16}/> Extrato do cliente</h3>
      <p>Em aberto, vencido e pagamentos dos últimos 12 meses, pronto para imprimir ou salvar em PDF e enviar.</p>
      <div className="finance-period-actions"><label>Cliente<input list="finance-statement-clients" value={customer} onChange={event => setCustomer(event.target.value)} placeholder="Digite o nome"/></label><datalist id="finance-statement-clients">{clientNames.map(name => <option key={name} value={name}/>)}</datalist><button type="button" className="outline-btn" disabled={customer.trim().length < 2} onClick={openStatement}><FileText size={15}/> Abrir extrato</button></div>
    </section>
  </div>;
}
