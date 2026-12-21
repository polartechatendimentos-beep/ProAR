"use client";

import { use, useEffect, useState } from "react";

type Item = { description: string; quantity: number; unitValue: number; total: number };
type Option = { id: string; label: string; title?: string; description?: string; items: Item[]; total: number };
type Budget = { token: string; companyName: string; companyPhone?: string; client: string; reference?: string; validUntil?: string; createdAt?: string; total: number; discount?: number; notes?: string; items: Item[]; options?: Option[]; recommendedOption?: string; decision?: { decision: "Aprovado" | "Recusado"; name: string; comment?: string; at: string; optionId?: string; optionLabel?: string; optionTotal?: number } };

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const day = (value?: string) => value ? value.slice(0, 10).split("-").reverse().join("/") : "";

export default function PublicBudget({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [budget, setBudget] = useState<Budget | null>(null);
  const [today, setToday] = useState("");
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [option, setOption] = useState("");
  useEffect(() => {
    let active = true;
    fetch(`/api/budget-link?token=${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async response => { const result = await response.json(); if (!response.ok) throw new Error(result.error); return result; })
      .then(result => { if (active) { setBudget(result.budget); setToday(result.today); } })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Orçamento indisponível."); });
    return () => { active = false; };
  }, [token]);
  const answer = async (decision: "Aprovado" | "Recusado") => {
    if (sending) return;
    if (decision === "Recusado" && !window.confirm("Confirmar a recusa deste orçamento?")) return;
    setSending(true); setError("");
    try {
      const response = await fetch("/api/budget-link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, decision, name, comment, ...(decision === "Aprovado" && option ? { option } : {}) }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setBudget(result.budget);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Não foi possível enviar a resposta."); }
    finally { setSending(false); }
  };
  const expired = Boolean(budget?.validUntil && today && budget.validUntil < today);
  const options = budget?.options?.length ? budget.options : null;
  const picked = options?.find(item => item.id === option);
  const itemsTable = (items: Item[]) => <div style={{ overflowX: "auto" }}><table><thead><tr><th>Descrição</th><th className="n">Qtd.</th><th className="n">Valor unit.</th><th className="n">Total</th></tr></thead><tbody>{items.map((item, index) => <tr key={index}><td>{item.description}</td><td className="n">{item.quantity.toLocaleString("pt-BR")}</td><td className="n">{money(item.unitValue)}</td><td className="n">{money(item.total)}</td></tr>)}</tbody></table></div>;
  return <main className="public-budget">
    <meta name="robots" content="noindex,nofollow,noarchive"/>
    <style>{`
      .public-budget{min-height:100vh;margin:0;padding:24px 16px 48px;background:#eef3f9;color:#0b2545;font-family:Inter,Arial,sans-serif}
      .pb-card{max-width:760px;margin:0 auto;background:#fff;border-radius:16px;box-shadow:0 10px 30px rgba(11,37,69,.12);overflow:hidden}
      .pb-head{padding:22px 24px;background:linear-gradient(135deg,#0655a8,#0891b2);color:#fff}
      .pb-head h1{margin:0 0 4px;font-size:22px}.pb-head p{margin:0;opacity:.9}
      .pb-body{padding:20px 24px;display:grid;gap:16px}
      .pb-meta{display:flex;flex-wrap:wrap;gap:8px 20px;font-size:14px;color:#334e68}
      table{width:100%;border-collapse:collapse;font-size:14px}th,td{padding:10px 8px;border-bottom:1px solid #e3eaf2;text-align:left}th{font-size:12px;color:#486581;text-transform:uppercase;letter-spacing:.04em}td.n,th.n{text-align:right;white-space:nowrap}
      .pb-total{display:flex;justify-content:space-between;align-items:center;padding:14px 16px;border-radius:12px;background:#e6f6fa;font-size:18px;font-weight:800}
      .pb-form{display:grid;gap:10px}.pb-form label{display:grid;gap:4px;font-size:14px;font-weight:600}
      .pb-form input,.pb-form textarea{font:inherit;padding:12px;border:1px solid #bcccdc;border-radius:10px;min-height:44px}
      .pb-actions{display:flex;gap:10px;flex-wrap:wrap}.pb-actions button{flex:1;min-height:48px;border:0;border-radius:12px;font-size:16px;font-weight:800;cursor:pointer}
      .pb-approve{background:#0f9d58;color:#fff}.pb-reject{background:#fff;color:#b42318;border:2px solid #f3b4ad!important}
      button:disabled{opacity:.6;cursor:not-allowed}
      .pb-result{padding:16px;border-radius:12px;font-weight:700}.pb-result.ok{background:#e3f9ec;color:#0b6b3a}.pb-result.no{background:#fdecea;color:#b42318}
      .pb-error{padding:12px;border-radius:10px;background:#fff4e5;color:#8a4b00}
      .pb-foot{font-size:12px;color:#627d98;text-align:center;margin-top:16px}
      .pb-options{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));border:0;margin:0;padding:0}
      .pb-options legend{font-weight:800;margin-bottom:8px;padding:0}
      .pb-option{position:relative;display:grid;gap:8px;align-content:start;padding:16px;border:2px solid #d9e2ec;border-radius:14px;background:#fff;cursor:pointer}
      .pb-option:has(input:checked){border-color:#0655a8;background:#f0f6ff;box-shadow:0 0 0 3px rgba(6,85,168,.15)}
      .pb-option:has(input:focus-visible){outline:3px solid #0891b2;outline-offset:2px}
      .pb-option input{position:absolute;opacity:0;pointer-events:none}
      .pb-option b{font-size:18px}.pb-option strong{font-size:22px;color:#0b2545}.pb-option p{margin:0;font-size:14px;color:#334e68}
      .pb-option ul{margin:0;padding-left:18px;font-size:13px;color:#334e68;display:grid;gap:2px}
      .pb-badge{justify-self:start;padding:2px 10px;border-radius:999px;background:#0655a8;color:#fff;font-size:12px;font-weight:700}
      .pb-option.chosen{border-color:#0f9d58;background:#e3f9ec}
    `}</style>
    {!budget && !error && <p style={{ textAlign: "center" }}>Carregando orçamento...</p>}
    {!budget && error && <div className="pb-card"><div className="pb-body"><div className="pb-error" role="alert">{error}</div></div></div>}
    {budget && <div className="pb-card">
      <header className="pb-head"><h1>Orçamento {budget.companyName}</h1><p>Para {budget.client}{budget.reference ? ` • ${budget.reference}` : ""}</p></header>
      <div className="pb-body">
        <div className="pb-meta">{budget.createdAt && <span>Emitido em {day(budget.createdAt)}</span>}{budget.validUntil && <span>Válido até {day(budget.validUntil)}</span>}{budget.companyPhone && <span>Contato: {budget.companyPhone}</span>}</div>
        {options ? <fieldset className="pb-options" disabled={Boolean(budget.decision) || expired || sending}>
          <legend>{budget.decision ? "Opções deste orçamento" : "Escolha uma opção"}</legend>
          {options.map(item => <label key={item.id} className={`pb-option${budget.decision?.optionId === item.id ? " chosen" : ""}`}>
            <input type="radio" name="option" value={item.id} checked={option === item.id} onChange={() => setOption(item.id)}/>
            {budget.decision?.optionId === item.id ? <span className="pb-badge" style={{ background: "#0f9d58" }}>Escolhida</span> : budget.recommendedOption === item.id ? <span className="pb-badge">Recomendada</span> : null}
            <b>{item.label}</b>
            {item.title && <p style={{ fontWeight: 700, color: "#0b2545" }}>{item.title}</p>}
            {item.description && <p style={{ whiteSpace: "pre-wrap" }}>{item.description}</p>}
            <ul>{item.items.map((entry, index) => <li key={index}>{entry.quantity.toLocaleString("pt-BR")} × {entry.description}</li>)}</ul>
            <strong>{money(item.total)}</strong>
          </label>)}
        </fieldset>
        : <>{itemsTable(budget.items)}</>}
        {picked && !budget.decision && <details><summary>Ver os valores de cada item da opção {picked.label}</summary>{itemsTable(picked.items)}</details>}
        {budget.discount ? <div className="pb-meta"><span>Desconto{options ? " já aplicado em cada opção" : ""}: {money(budget.discount)}</span></div> : null}
        {!options && <div className="pb-total"><span>Total</span><span>{money(budget.total)}</span></div>}
        {picked && !budget.decision && <div className="pb-total"><span>Opção {picked.label}</span><span>{money(picked.total)}</span></div>}
        {budget.notes && <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{budget.notes}</p>}
        {budget.decision ? <div className={`pb-result ${budget.decision.decision === "Aprovado" ? "ok" : "no"}`} role="status">Orçamento {budget.decision.decision === "Aprovado" ? "aprovado" : "recusado"} por {budget.decision.name} em {day(budget.decision.at)}{budget.decision.optionLabel ? `, opção ${budget.decision.optionLabel}${typeof budget.decision.optionTotal === "number" ? ` (${money(budget.decision.optionTotal)})` : ""}` : ""}. {budget.decision.decision === "Aprovado" ? "A empresa entrará em contato para agendar." : "Obrigado pelo retorno."}</div>
          : expired ? <div className="pb-error" role="alert">Este orçamento passou da validade. Peça uma versão atualizada à empresa.</div>
          : <form className="pb-form" onSubmit={event => { event.preventDefault(); void answer("Aprovado"); }}>
            <label>Seu nome<input value={name} onChange={event => setName(event.target.value)} autoComplete="name" required minLength={3} maxLength={120} placeholder="Nome de quem aprova"/></label>
            <label>Observação (opcional)<textarea value={comment} onChange={event => setComment(event.target.value)} maxLength={500} rows={2} placeholder="Ex.: melhor dia para a visita"/></label>
            {error && <div className="pb-error" role="alert">{error}</div>}
            {options && !picked && <p style={{ margin: 0, fontSize: 14, color: "#486581" }}>Escolha uma das opções acima para aprovar.</p>}
            <div className="pb-actions"><button className="pb-approve" type="submit" disabled={sending || name.trim().length < 3 || Boolean(options && !picked)}>{sending ? "Enviando..." : picked ? `Aprovar opção ${picked.label}` : "Aprovar orçamento"}</button><button className="pb-reject" type="button" disabled={sending || name.trim().length < 3} onClick={() => void answer("Recusado")}>Recusar</button></div>
          </form>}
      </div>
    </div>}
    <p className="pb-foot">Resposta registrada com nome, data e hora. Gerado pelo ProAR.</p>
  </main>;
}
