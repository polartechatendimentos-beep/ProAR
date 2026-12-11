"use client";
import { useEffect, useRef, useState } from "react";
import { Building2, Wrench, CalendarDays } from "lucide-react";
import styles from "../app/atendimento/workspace.module.css";
type Order = {id:string;service?:string;status?:string;date?:string;time?:string;unit?:string;sector?:string;room?:string;visitMessage?:string};
type Budget = ReturnType<typeof import("../lib/chatdesk-actions").chatBudgetPreviews>[number] & { version: string };
const currency = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const percent = (value: number) => value.toLocaleString("pt-BR", { maximumFractionDigits: 4 }) + "%";
function BudgetScope({items}: {items: Budget["scope"]}) {
  return <ul>{items.map((item,index) => <li key={index}>
    {item.quantity !== null ? item.quantity + (item.unit ? " " + item.unit : "") + " × " : ""}{item.description}
    {item.unitValue !== null && <> · {currency(item.unitValue)}{item.unit ? " / " + item.unit : " por unidade"}</>}
    {item.priceRule && <small>Origem do preço: {item.priceRule}</small>}
    {!!item.discountPercent && <small>Desconto do item: {percent(item.discountPercent)}</small>}
  </li>)}</ul>;
}
type Context = { customer: {id:string;name:string;address?:string;phone?:string}|null;ambiguous:boolean;maySendBudget?:boolean;budgets?:Budget[];orderCount:number;equipmentCount:number;orders:Order[];upcoming:Order[];units:string[];equipmentOptions:{id:string;name?:string;serialNumber?:string}[];filteredOrderCount:number;equipment:{id:string;name?:string;brand?:string;model?:string;capacityBtus?:number;serialNumber?:string}[] };
export function ChatdeskCustomerContext({companyId,phone,onAction,onInsertVisit}:{ companyId:string; phone:string; onAction:()=>void; onInsertVisit?:(message:string)=>void }) {
  const [data,setData] = useState<Context|null>(null);
  const [error,setError] = useState("");
  const [pdfStatus, setPdfStatus] = useState("");
  const [pdfBusy, setPdfBusy] = useState(false);
  const pendingSend = useRef<{ key: string; id: string } | null>(null);
  async function sendBudget(budget: Budget) {
    if (pdfBusy || !window.confirm("Enviar o PDF de " + budget.id + (budget.reference ? " (" + budget.reference + ")" : "") + " ao WhatsApp desta conversa?")) return;
    const key = JSON.stringify([companyId, phone, budget.id, budget.version]);
    if (pendingSend.current?.key !== key) pendingSend.current = { key, id: crypto.randomUUID() };
    const requestId = pendingSend.current.id;
    setPdfBusy(true);
    setPdfStatus("");
    try {
      const response = await fetch("/api/atendimento/acoes", {
        method: "POST",
        headers: {"X-Proar-Company-ID": companyId, "Content-Type": "application/json"},
        body: JSON.stringify({kind: "sendBudgetPdf", phone, budgetId: budget.id, version: budget.version, requestId}),
      });
      const result = await response.json();
      setPdfStatus(result.message || result.error || "Confira o histórico antes de repetir o envio.");
    } catch {
      setPdfStatus("Envio sem confirmação. Confira o histórico.");
    } finally {
      setPdfBusy(false);
    }
  }
  const [pdfPreview, setPdfPreview] = useState<{url: string; id: string; version: string; filename: string} | null>(null);
  const pdfRequest = useRef<AbortController | null>(null);
  useEffect(() => () => pdfRequest.current?.abort(), []);
  useEffect(() => () => { if (pdfPreview) URL.revokeObjectURL(pdfPreview.url); }, [pdfPreview]);
  async function loadBudgetPdf(budget: Budget, preview: boolean) {
    if (pdfBusy || pdfRequest.current) return;
    const controller = new AbortController();
    pdfRequest.current = controller;
    setPdfStatus("");
    setPdfBusy(true);
    try {
      const params = new URLSearchParams({contextPhone: phone, budgetPdf: budget.id, version: budget.version});
      const response = await fetch("/api/atendimento/acoes?" + params, {headers: {"X-Proar-Company-ID":companyId}, cache:"no-store", signal:controller.signal});
      if (!response.ok) throw new Error((await response.json()).error || "PDF indisponível.");
      const pdf = await response.blob();
      if (controller.signal.aborted) return;
      if (pdf.type !== "application/pdf") throw new Error("Não foi possível abrir o PDF.");
      const url = URL.createObjectURL(pdf);
      const filename = "proar-orcamento-" + budget.id.replace(/[^A-Za-z0-9_-]/g, "_").slice(0,80) + ".pdf";
      if (preview) {
        setPdfPreview({url, id: budget.id, version: budget.version, filename});
        return;
      }
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      if (!controller.signal.aborted) setPdfStatus(error instanceof Error ? error.message : "PDF indisponível.");
    } finally {
      pdfRequest.current = null;
      if (!controller.signal.aborted) setPdfBusy(false);
    }
  }
  const [unit,setUnit] = useState("");
  const [equipmentId,setEquipmentId] = useState("");
  const [loadedFilter,setLoadedFilter] = useState("");
  const query = new URLSearchParams({contextPhone:phone,unit,equipmentId}).toString();
  useEffect(()=>{
    setError("");
    const controller=new AbortController();
    void fetch(`/api/atendimento/acoes?${query}`,{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal}).then(async response=>{const result=await response.json();if(!response.ok||!result.context)throw new Error(result.error||"Ficha indisponível.");return result.context;}).then(result=>{if(!controller.signal.aborted){setData(result);setLoadedFilter(query);}}).catch(error=>{if(!controller.signal.aborted)setError(error instanceof Error?error.message:"Ficha indisponível.");});
    return()=>controller.abort();
  },[companyId,query]);
  return <section className={styles.customerContext} aria-label="Ficha do cliente"><span className={styles.eyebrow}><Building2 size={13}/> FICHA DO CLIENTE</span>{error?<p role="alert">{error}</p>:!data?<p>Consultando cadastro e histórico…</p>:data.customer?<><h3>{data.customer.name}</h3><small>{data.customer.id}</small><p>{data.customer.address||"Endereço não informado."}</p><div className={styles.contextStats}><span><Wrench size={13}/>{data.equipmentCount} equipamento(s)</span><span><CalendarDays size={13}/>{data.orderCount} OS</span></div>{data.units.length>0 && <label>Unidade<select value={unit} onChange={event=>setUnit(event.target.value)}><option value="">Todas as unidades</option>{data.units.map(name=><option key={name} value={name}>{name}</option>)}</select></label>}
    {data.equipmentOptions.length>0 && <label>Equipamento<select value={equipmentId} onChange={event=>setEquipmentId(event.target.value)}><option value="">Todos os equipamentos</option>{data.equipmentOptions.map(item=><option key={item.id} value={item.id}>{[item.name||item.id,item.serialNumber].filter(Boolean).join(" • ")}</option>)}</select></label>}
    {loadedFilter!==query?<p role="status">Atualizando o histórico…</p>:<>
      <details open><summary>Próximas visitas</summary>{data.upcoming.length?data.upcoming.map(order=><article key={order.id}><b>{order.id}</b><span>{order.service}</span><small>{[order.unit,order.sector,order.room].filter(Boolean).join(" • ")||"Unidade não informada"} • {order.date?.split("-").reverse().join("/")} {order.time} • {order.status}</small>{onInsertVisit && order.visitMessage && <button type="button" onClick={() => { if (order.visitMessage) onInsertVisit(order.visitMessage); }}>Inserir visita confirmada no rascunho</button>}</article>):<p>Nenhuma visita com data e horário para esta seleção.</p>}</details>
      <details><summary>Ordens de serviço • {data.filteredOrderCount} encontrada(s)</summary>{data.orders.length?data.orders.map(order=><article key={order.id}><b>{order.id}</b><span>{order.service}</span><small>{[order.unit,order.sector,order.room].filter(Boolean).join(" • ")||"Unidade não informada"} • {order.date?.split("-").reverse().join("/")} {order.time} • {order.status}</small></article>):<p>Nenhuma OS para esta seleção.</p>}{data.filteredOrderCount>data.orders.length && <p>Mostrando as cinco OS mais recentes desta seleção.</p>}</details>
    </>}
    {!!data.budgets?.length && <details><summary>Prévia dos orçamentos</summary>{pdfStatus && <p role="alert">{pdfStatus}</p>}{data.budgets.map(budget => <article key={budget.id}>
      <b>{budget.id}{budget.reference ? " · " + budget.reference : ""}</b>
      {budget.alternativeToBudgetId && <small>Alternativa ao orçamento {budget.alternativeToBudgetId}</small>}
      <span>Total {currency(budget.total)} · {budget.paymentMethod || "Pagamento não informado"}</span>
      {!!budget.discount && <small>Desconto geral de {currency(budget.discount)}</small>}
      <small>{budget.validUntil ? "Válido até " + budget.validUntil.split("-").reverse().join("/") : "Validade não informada"}</small>
      {budget.installments.length > 0 && <small>
        {budget.installments.every(value => value === budget.installments[0])
          ? budget.installments.length + " × " + currency(budget.installments[0] / 100)
          : budget.installments.map(value => currency(value / 100)).join(" + ")}
        {" · Total parcelado " + currency(budget.installments.reduce((sum,value) => sum + value, 0) / 100)}
      </small>}
      {budget.orderIds.length > 0 && <small>OS geradas: {budget.orderIds.join(" · ")}</small>}
      <button type="button" disabled={pdfBusy || loadedFilter !== query} onClick={() => void loadBudgetPdf(budget, false)}>Baixar PDF desta revisão</button>
      <button type="button" disabled={pdfBusy || loadedFilter !== query || !budget.scopeComplete} onClick={() => void loadBudgetPdf(budget, true)}>Visualizar PDF desta revisão</button>
      {loadedFilter === query && pdfPreview?.id === budget.id && pdfPreview.version === budget.version && <div>
        <iframe src={pdfPreview.url} title={"PDF do orçamento " + budget.id} style={{width:"100%",height:"min(65vh, 520px)",border:0}}/>
        <a href={pdfPreview.url} target="_blank" rel="noopener noreferrer">Abrir PDF em outra aba</a>
        <a href={pdfPreview.url} download={pdfPreview.filename}>Baixar PDF visualizado</a>
        <button type="button" onClick={() => setPdfPreview(null)}>Fechar prévia</button>
      </div>}
      {data.maySendBudget && <button type="button" disabled={pdfBusy || loadedFilter !== query || !budget.scopeComplete} onClick={() => void sendBudget(budget)}>Enviar esta revisão pelo WhatsApp</button>}
      <BudgetScope items={budget.scope.filter(item => !item.optional)}/>
      {budget.scope.some(item => item.optional) && <section aria-label="Serviços opcionais">
        <b>Serviços opcionais · fora do total</b>
        <BudgetScope items={budget.scope.filter(item => item.optional)}/>
      </section>}
    </article>)}</details>}
    <details><summary>Equipamentos • até 5 registros</summary>{data.equipment.length?data.equipment.map(item=><article key={item.id}><b>{item.name||item.id}</b><span>{[item.brand,item.model,item.capacityBtus?`${item.capacityBtus} BTUs`:""].filter(Boolean).join(" • ")}</span>{item.serialNumber&&<small>Série: {item.serialNumber}</small>}</article>):<p>Nenhum equipamento disponível ao seu perfil.</p>}</details></>:<p>{data.ambiguous?"Mais de um cadastro usa este telefone. Confira o cliente em Ações no sistema.":"Cadastro não localizado para este telefone. Você pode consultar ou iniciar um cadastro."}</p>}<button onClick={onAction}>{data?.customer?"Consultar ou agendar atendimento":"Consultar ou cadastrar cliente"}</button></section>;
}
