"use client";

import { use, useEffect, useState } from "react";

type Item = { description: string; quantity: number; unitValue: number; total: number };
type Budget = { workOrderOpened?:boolean; token: string; version:string; companyCnpj?:string; paymentMethod?:string; surcharge?:number; otherCharges?:number; companyName: string; companyPhone?: string; client: string; reference?: string; validUntil?: string; createdAt?: string; total: number; discount?: number; notes?: string; items: Item[]; decision?: { decision: "Aprovado" | "Recusado"; name: string; comment?: string; at: string } };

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
  const [confirmed,setConfirmed]=useState(false),[authorizeWorkOrder,setAuthorizeWorkOrder]=useState(false);
  const [pdfBusy,setPdfBusy]=useState(false),[pdfNotice,setPdfNotice]=useState("");
  const downloadPdf=async()=>{
   if(!budget||pdfBusy)return;
   setPdfBusy(true);setPdfNotice("");
   try{const params=new URLSearchParams({token,format:"pdf",version:budget.version});const response=await fetch("/api/budget-link?"+params,{cache:"no-store",referrerPolicy:"no-referrer"});
    if(!response.ok){const data=await response.json();throw Error(data.error||"PDF indisponível.");}
    if(response.headers.get("content-type")?.split(";")[0]!=="application/pdf")throw Error("Arquivo não confirmado.");
    const link=document.createElement("a"),url=URL.createObjectURL(await response.blob());link.href=url;link.download="orcamento-proar.pdf";link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);setPdfNotice("PDF preparado com sucesso.");
   }catch(e){setPdfNotice(e instanceof Error?e.message:"Não foi possível preparar o PDF.");}finally{setPdfBusy(false);}
  };
  useEffect(() => {
    let active = true;
    fetch(`/api/budget-link?token=${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async response => { const result = await response.json(); if (!response.ok) throw new Error(result.error); return result; })
      .then(result => { if (active) { setBudget(result.budget); setToday(result.today); } })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Orçamento indisponível."); });
    return () => { active = false; };
  }, [token]);
  const answer = async (decision: "Aprovado" | "Recusado") => {
    if (sending||!budget?.version||!confirmed) return;
    if (decision === "Recusado" && !window.confirm("Confirmar a recusa deste orçamento?")) return;
    setSending(true); setError("");
    try {
      const response = await fetch("/api/budget-link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, version:budget.version, decision, name, comment, confirmed:true, authorizeWorkOrder:decision==="Aprovado"&&authorizeWorkOrder }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setBudget(result.budget);setConfirmed(false);setAuthorizeWorkOrder(false);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Não foi possível enviar a resposta."); }
    finally { setSending(false); }
  };
  const expired = Boolean(budget?.validUntil && today && budget.validUntil < today);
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
      .pb-print{border:1px solid #bcccdc;background:white;color:#0b2545;padding:9px 14px;border-radius:8px;font-weight:700;cursor:pointer;justify-self:start}
      @page {size:A4;margin:15mm} @media print{.public-budget{padding:0;background:#fff;color:#0b2545}.pb-card{max-width:none;box-shadow:none;border-radius:0;overflow:visible}.pb-head{print-color-adjust:exact;-webkit-print-color-adjust:exact}.pb-form,.pb-print,.pb-error{display:none!important}.pb-body{padding:12px 0}.pb-total{print-color-adjust:exact;-webkit-print-color-adjust:exact}thead{display:table-header-group}tr{break-inside:avoid}.pb-foot{margin-top:12px}}
    `}</style>
    {!budget && !error && <p style={{ textAlign: "center" }}>Carregando orçamento...</p>}
    {!budget && error && <div className="pb-card"><div className="pb-body"><div className="pb-error" role="alert">{error}</div></div></div>}
    {budget && <div className="pb-card">
      <header className="pb-head"><h1>Orçamento {budget.companyName}</h1><p>{budget.companyCnpj&&<>CNPJ: {budget.companyCnpj}<br/></>}Para {budget.client}{budget.reference ? ` • ${budget.reference}` : ""}</p></header>
      <div className="pb-body">
        <div className="pb-meta">{budget.createdAt && <span>Emitido em {day(budget.createdAt)}</span>}{budget.validUntil && <span>Válido até {day(budget.validUntil)}</span>}{budget.companyPhone && <span>Contato: {budget.companyPhone}</span>}</div>
        <div style={{ overflowX: "auto" }}><table><thead><tr><th>Descrição</th><th className="n">Qtd.</th><th className="n">Valor unit.</th><th className="n">Total</th></tr></thead><tbody>{budget.items.map((item, index) => <tr key={index}><td>{item.description}</td><td className="n">{item.quantity.toLocaleString("pt-BR")}</td><td className="n">{money(item.unitValue)}</td><td className="n">{money(item.total)}</td></tr>)}</tbody></table></div>
        {(budget.discount||budget.surcharge||budget.otherCharges||budget.paymentMethod)?<div className="pb-meta">{budget.discount?<span>Desconto: {money(budget.discount)}</span>:null}{budget.surcharge?<span>Acréscimo: {money(budget.surcharge)}</span>:null}{budget.otherCharges?<span>Outros ajustes da proposta: {money(budget.otherCharges)}</span>:null}{budget.paymentMethod&&<span>Pagamento: {budget.paymentMethod}</span>}</div>:null}
        <div className="pb-total"><span>Total</span><span>{money(budget.total)}</span></div>
        {budget.notes && <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{budget.notes}</p>}
        <div className="pb-actions"><button className="pb-print" type="button" disabled={pdfBusy} onClick={()=>void downloadPdf()}>{pdfBusy?"Preparando PDF…":"Baixar PDF timbrado"}</button><button className="pb-print" type="button" onClick={()=>window.print()}>Imprimir</button></div>{pdfNotice&&<p role="status" className="pb-print">{pdfNotice}</p>}
        {budget.decision ? <div className={`pb-result ${budget.decision.decision === "Aprovado" ? "ok" : "no"}`} role="status">Orçamento {budget.decision.decision === "Aprovado" ? "aprovado" : "recusado"} por {budget.decision.name} em {day(budget.decision.at)}. {budget.decision.decision === "Aprovado" ? budget.workOrderOpened?"Ordem de serviço aberta. Nenhum horário ou técnico foi reservado.":"O agendamento ainda precisa ser confirmado pela equipe." : "Obrigado pelo retorno."}</div>
          : expired ? <div className="pb-error" role="alert">Este orçamento passou da validade. Peça uma versão atualizada à empresa.</div>
          : <form className="pb-form" onSubmit={event => { event.preventDefault(); void answer("Aprovado"); }}>
            <label>Seu nome<input value={name} onChange={event => setName(event.target.value)} autoComplete="name" required minLength={3} maxLength={120} placeholder="Nome de quem aprova"/></label>
            <label>Observação (opcional)<textarea value={comment} onChange={event => setComment(event.target.value)} maxLength={500} rows={2} placeholder="Ex.: melhor dia para a visita"/></label>
            {error && <div className="pb-error" role="alert">{error}</div>}
            <label><span><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Li os itens, valores e condições desta proposta e confirmo minha decisão.</span></label>
            <label><span><input type="checkbox" checked={authorizeWorkOrder} onChange={e=>setAuthorizeWorkOrder(e.target.checked)}/> Se eu aprovar, autorizo também a abertura da ordem de serviço. O dia, horário e endereço do atendimento serão confirmados separadamente.</span></label><div className="pb-actions"><button className="pb-approve" type="submit" disabled={sending || !confirmed || name.trim().length < 3}>{sending ? "Enviando..." : "Aprovar orçamento"}</button><button className="pb-reject" type="button" disabled={sending || !confirmed || name.trim().length < 3} onClick={() => void answer("Recusado")}>Recusar</button></div>
          </form>}
      </div>
    </div>}
    <p className="pb-foot">Resposta registrada com nome, data e hora. Gerado pelo ProAR.</p>
  </main>;
}
