"use client";
import { useEffect, useRef, useState } from "react";
import { Building2, Wrench, CalendarDays } from "lucide-react";
import { differentConversationUnit } from "../lib/chatdesk-guided-intake";
import styles from "../app/atendimento/workspace.module.css";
import { compareChatBudgets } from "../lib/chatdesk-budget-comparison";
type Order = {id:string;scheduleHistory?:{id:string;description:string}[];executionAddress?:string;recordedParts?:{name:string;quantity:number}[];service?:string;status?:string;date?:string;time?:string;unit?:string;sector?:string;room?:string;previousVisit?:{date:string;time:string};whatsappConfirmedAt?:string;needsConfirmationTomorrow?:boolean;accessRequest?:string;visitMessage?:string};
type Budget = ReturnType<typeof import("../lib/chatdesk-actions").chatBudgetPreviews>[number] & { version: string; acceptanceAuthorization?: string };
const currency = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const percent = (value: number) => value.toLocaleString("pt-BR", { maximumFractionDigits: 4 }) + "%";
function BudgetScope({items, showOptional = false}: {items: Budget["scope"]; showOptional?: boolean}) {
  return <ul>{items.map((item,index) => <li key={index}>
    {item.quantity !== null ? item.quantity + (item.unit ? " " + item.unit : "") + " × " : ""}{item.description}
    {item.unitValue !== null && <> · {currency(item.unitValue)}{item.unit ? " / " + item.unit : " por unidade"}</>}
    {item.priceRule && <small>Origem do preço: {item.priceRule}</small>}
    {!!item.discountPercent && <small>Desconto do item: {percent(item.discountPercent)}</small>}
    {showOptional && <small>{item.optional ? "Opcional" : "Escopo principal"}</small>}
  </li>)}</ul>;
}
export type WaitingAppointment = {order:string;technicians:{id:string;name:string}[];duration:string};
type Context = { customer: {id:string;name:string;address?:string;phone?:string}|null;ambiguous:boolean;maySendBudget?:boolean;budgets?:Budget[];budgetComparisonHistory?:BudgetSnapshot[];orderCount:number;equipmentCount:number;orders:Order[];sharedAddresses?:{address:string;unit:string;visits:Order[]}[];materialPending?:Order[];waitingTechnicians?:WaitingAppointment["technicians"];waitingVisits?:(Order & {priority:string;duration?:number})[];visitUpdates?:{id:string;service:string;date:string;time:string;onWay:boolean}[];tomorrowVisits?:{id:string;time:string;unit:string;changeRequested:boolean}[];upcoming:Order[];units:string[];unitQuestion?:string;equipmentOptions:{id:string;name?:string;serialNumber?:string}[];nextMaintenance?:{date:string;name:string;unit:string};repeatedDefects?:{description:string;orders:string[]}[];addressHistory?:{orderId:string;address:string;date:string}[];roomHistory?:{orderId:string;unit:string;room:string;date:string}[];equipmentTechnicians?:{key:string;name:string;visits:number;latestOrder:string}[];latestCompleted?:{id:string;service:string;unit:string;date:string;tech:string};filteredOrderCount:number;equipment:{id:string;name?:string;brand?:string;model?:string;capacityBtus?:number;serialNumber?:string}[] };
type BudgetSnapshot = Omit<Budget, "version">;

function installments(values: number[]) {
  if (!values.length) return "Sem parcelas";
  const amounts = values.every(value => value === values[0])
    ? values.length + " × " + currency(values[0] / 100)
    : values.map(value => currency(value / 100)).join(" + ");
  return amounts + " · Total parcelado " + currency(values.reduce((sum, value) => sum + value, 0) / 100);
}

function CompareBudget({ revised, history }: { revised: Budget; history: BudgetSnapshot[] }) {
  const choices = history.filter(item => item.id !== revised.id);
  const [originalId, setOriginalId] = useState<string | undefined>(undefined);
  const selectedId = originalId ?? revised.alternativeToBudgetId ?? "";
  const original = choices.find(item => item.id === selectedId);
  if (!choices.length) return null;
  const changes = original && compareChatBudgets(original, revised);
  return <details>
    <summary>Comparar com outra proposta</summary>
    <label>Proposta original<select value={original?.id || ""} onChange={event => setOriginalId(event.target.value)}>
      <option value="">Selecione a proposta original</option>
      {choices.map(item => <option key={item.id} value={item.id}>{[item.id, item.reference].filter(Boolean).join(" · ")}</option>)}
    </select></label>
    {changes && <div aria-live="polite">
      <p>Original {original?.id} → Revisada {revised.id}</p>
      {changes.reference && <p>Referência {changes.reference.before || "—"} → {changes.reference.after || "—"}</p>}
      {changes.total && <p>Total {currency(changes.total.before)} → {currency(changes.total.after)}</p>}
      {changes.discount && <p>Desconto geral {currency(changes.discount.before)} → {currency(changes.discount.after)}</p>}
      {changes.validity && <p>Validade {changes.validity.before || "—"} → {changes.validity.after || "—"}</p>}
      {changes.payment && <p>Pagamento {changes.payment.before || "—"} → {changes.payment.after || "—"}</p>}
      {changes.installments && <p>Parcelas {installments(changes.installments.before)} → {installments(changes.installments.after)}</p>}
      {!changes.scopeComplete && <p>O escopo exibido está incompleto. Confira as propostas na Gestão.</p>}
      {!!changes.removed.length && <section><b>Itens removidos ou alterados na original</b><BudgetScope items={changes.removed} showOptional/></section>}
      {!!changes.added.length && <section><b>Itens incluídos ou alterados na revisada</b><BudgetScope items={changes.added} showOptional/></section>}
      {changes.scopeComplete && !changes.reference && !changes.total && !changes.discount && !changes.validity && !changes.payment &&
        !changes.installments && !changes.removed.length && !changes.added.length && <p>Sem diferenças nos campos comparados.</p>}
    </div>}
  </details>;
}
export function ChatdeskCustomerContext({companyId,phone,site,preference,onAction,onInsertVisit,onScheduleWaiting}:{ companyId:string; phone:string; site?:string; preference?:string; onAction:()=>void; onScheduleWaiting:(draft:WaitingAppointment)=>void; onInsertVisit?:(message:string)=>void }) {
  const [data,setData] = useState<Context|null>(null);
  const [error,setError] = useState("");
  const [pdfStatus, setPdfStatus] = useState("");
  const [pdfBusy, setPdfBusy] = useState(false);
  const pendingSend = useRef<{ key: string; id: string } | null>(null);
  async function sendBudget(budget: Budget) {
    if (!budget.scopeComplete || pdfBusy || !window.confirm("Enviar o PDF de " + budget.id + (budget.reference ? " (" + budget.reference + ")" : "") + " ao WhatsApp desta conversa?")) return;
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
    if (!budget.scopeComplete || pdfBusy || pdfRequest.current) return;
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
  return <section className={styles.customerContext} aria-label="Ficha do cliente"><span className={styles.eyebrow}><Building2 size={13}/> FICHA DO CLIENTE</span>{error?<p role="alert">{error}</p>:!data?<p>Consultando cadastro e histórico…</p>:data.customer?<><h3>{data.customer.name}</h3><small>{data.customer.id}</small><p>Endereço do cadastro: {data.customer.address||"Não informado."}</p><div className={styles.contextStats}><span><Wrench size={13}/>{data.equipmentCount} equipamento(s)</span><span><CalendarDays size={13}/>{data.orderCount} OS</span></div>{data.units.length>0 && <label>Unidade<select value={unit} onChange={event=>setUnit(event.target.value)}><option value="">Todas as unidades</option>{data.units.map(name=><option key={name} value={name}>{name}</option>)}</select></label>}
    {preference?.trim() && <p><strong>Preferência de horário registrada na conversa</strong> · {preference}</p>}
    {loadedFilter === query && !unit && !site?.trim() && data.unitQuestion && onInsertVisit && <button type="button" onClick={() => { if (data.unitQuestion) onInsertVisit(data.unitQuestion); }}>Preparar pergunta sobre a unidade</button>}
    {differentConversationUnit(site,unit) && <p role="status">Unidade informada na conversa: {site}. Você está consultando o histórico de {unit}.</p>}
    {data.equipmentOptions.length>0 && <label>Equipamento<select value={equipmentId} onChange={event=>setEquipmentId(event.target.value)}><option value="">Todos os equipamentos</option>{data.equipmentOptions.map(item=><option key={item.id} value={item.id}>{[item.name||item.id,item.serialNumber].filter(Boolean).join(" • ")}</option>)}</select></label>}
    {loadedFilter!==query?<p role="status">Atualizando o histórico…</p>:<>
      {!!data.waitingVisits?.length && <details open><summary>Aguardando primeiro agendamento ({data.waitingVisits.length})</summary>
        {data.waitingVisits.map(order=><article key={order.id}><b>{order.id}</b><span>{[order.priority,order.unit,order.service].filter(Boolean).join(" · ")}</span>{!!data.waitingTechnicians?.length && <button type="button" onClick={()=>onScheduleWaiting({order:order.id,duration:String(order.duration || 60),technicians:data.waitingTechnicians || []})}>Agendar primeira visita</button>}</article>)}
      </details>}
      {!!data.materialPending?.length && <details open><summary>OS aguardando peça ou material ({data.materialPending.length})</summary>
        {data.materialPending.map(order=><article key={order.id}><b>{order.id} · {order.status}</b>
          <span>{[order.unit,order.service].filter(Boolean).join(" · ")}</span></article>)}
      </details>}
      {!!data.sharedAddresses?.length && <details><summary>Visitas que podem ser combinadas</summary>
        {data.sharedAddresses.map(group=><article key={group.visits[0].id}>
          <b>{group.address}</b>{group.unit && <small>{group.unit}</small>}
          <ul>{group.visits.map(visit=><li key={visit.id}>{visit.date?.split("-").reverse().join("/")} às {visit.time} · {visit.id} · {visit.service}</li>)}</ul>
        </article>)}
      </details>}
      {!!data.visitUpdates?.length && <details open><summary>Deslocamento e horário de hoje</summary>
        {data.visitUpdates.map(order => <article key={order.id}>
          <b>{order.id} · {order.service}</b>
          <small>{order.time} · {order.onWay ? "Técnico a caminho" : "Horário previsto passou. Confira com a equipe."}</small>
          {onInsertVisit && order.onWay && <button type="button" onClick={() => onInsertVisit(
            `A equipe está a caminho para a visita de hoje referente à OS ${order.id}.`
          )}>Preparar aviso de deslocamento</button>}
          {onInsertVisit && <details><summary>Informar atraso confirmado pela equipe</summary>
            <form onSubmit={event => {
              event.preventDefault();
              const form = event.currentTarget;
              const estimate = String(new FormData(form).get("estimate") || "");
              if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(estimate)) return;
              const input = form.elements.namedItem("estimate") as HTMLInputElement;
              const arrival = new Date(order.date + "T" + estimate + ":00-03:00");
              if (arrival.getTime() <= Date.now() || (order.time && estimate <= order.time)) {
                input.setCustomValidity("Informe uma previsão para hoje após o horário atual e o horário original da visita.");
                input.reportValidity();
                return;
              }
              onInsertVisit(`A equipe informou um atraso para a visita de hoje referente à OS ${order.id}. A nova previsão de chegada é às ${estimate} (horário de Brasília). Esse horário funciona para você?`);
              form.reset();
            }}>
              <label>Nova previsão de chegada informada pela equipe<input required type="time" name="estimate" onInput={event=>event.currentTarget.setCustomValidity("")}/></label>
              <button type="submit">Inserir aviso no rascunho</button>
            </form></details>}
        </article>)}</details>}
      {loadedFilter === query && data.nextMaintenance && <article><strong>Próxima preventiva cadastrada</strong><span>{data.nextMaintenance.date.split("-").reverse().join("/")} · {[data.nextMaintenance.name,data.nextMaintenance.unit].filter(Boolean).join(" · ")}</span></article>}
      {loadedFilter === query && equipmentId && !!data.repeatedDefects?.length && <details><summary>Sintomas repetidos neste equipamento</summary>
        {data.repeatedDefects.map(entry => <p key={entry.description}>{entry.description} · {entry.orders.join(", ")}</p>)}
      </details>}
      {loadedFilter === query && equipmentId && (data.addressHistory?.length ?? 0) > 1 && <details>
        <summary>Mesmo aparelho atendido em endereços diferentes</summary>
        <ul>{data.addressHistory?.map(visit => <li key={visit.orderId}>{visit.address} · OS {visit.orderId}{visit.date && " · " + visit.date}</li>)}</ul>
      </details>}
      {loadedFilter === query && equipmentId && !!data.roomHistory?.length && <details><summary>Ambientes registrados nas OS deste equipamento</summary>
        <ol>{data.roomHistory.map(visit => <li key={visit.orderId}>{[visit.unit, visit.room].filter(Boolean).join(" • ")} — OS {visit.orderId}{visit.date && " · " + visit.date}</li>)}</ol>
      </details>}
      {!!data.equipmentTechnicians?.length && <article><strong>Técnicos com OS concluída neste equipamento</strong>
        {data.equipmentTechnicians.map(person => <span key={person.key}>{person.name} · {person.visits} {person.visits === 1 ? "visita" : "visitas"} · Última OS {person.latestOrder}</span>)}
      </article>}
      {data.latestCompleted && <article><strong>Última OS concluída · {data.latestCompleted.id}</strong>
        <span>{data.latestCompleted.service}</span>
        <small>{[data.latestCompleted.unit, data.latestCompleted.date && "Visita " + data.latestCompleted.date.split("-").reverse().join("/"), data.latestCompleted.tech && "Técnico: " + data.latestCompleted.tech].filter(Boolean).join(" • ")}</small>
      </article>}
      {loadedFilter === query && !!data.tomorrowVisits?.length && <details><summary>Visitas de amanhã que precisam de atenção ({data.tomorrowVisits.length})</summary>
        <ul>{data.tomorrowVisits.map(visit => <li key={visit.id}><b>{visit.time} · {visit.id}</b> {visit.unit} — {visit.changeRequested ? "Cliente pediu remarcação" : "Aguardando confirmação"}</li>)}</ul>
      </details>}
      <details open><summary>Próximas visitas</summary>{data.upcoming.length?data.upcoming.map(order=><article key={order.id}><b>{order.id}</b><span>{order.service}</span><small>{[order.unit,order.sector,order.room].filter(Boolean).join(" • ")||"Unidade não informada"} • {order.date?.split("-").reverse().join("/")} {order.time} • {order.status}</small>{order.previousVisit && <small>Horário anterior: {order.previousVisit.date.split("-").reverse().join("/")} às {order.previousVisit.time}</small>}
        {order.whatsappConfirmedAt && <small>Confirmação pelo WhatsApp do cliente em {new Date(order.whatsappConfirmedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})} (Brasília)</small>}
        {order.needsConfirmationTomorrow && <strong>Visita amanhã · confirmação pendente</strong>}
        {onInsertVisit && order.accessRequest && <button type="button" onClick={() => { if (order.accessRequest) onInsertVisit(order.accessRequest); }}>Preparar confirmação de endereço e acesso</button>}
        {onInsertVisit && order.visitMessage && <button type="button" onClick={() => { if (order.visitMessage) onInsertVisit(order.visitMessage); }}>Inserir visita confirmada no rascunho</button>}</article>):<p>Nenhuma visita com data e horário para esta seleção.</p>}</details>
      <details><summary>Ordens de serviço • {data.filteredOrderCount} encontrada(s)</summary>{data.orders.length?data.orders.map(order=><article key={order.id}><b>{order.id}</b><span>{order.service}</span><small>{[order.unit,order.sector,order.room].filter(Boolean).join(" • ")||"Unidade não informada"} • {order.date?.split("-").reverse().join("/")} {order.time} • {order.status}</small><small>Endereço de execução: {order.executionAddress || "Não informado na OS"}</small>{!!order.scheduleHistory?.length && <details><summary>Histórico da programação ({order.scheduleHistory.length})</summary>
        <ol>{order.scheduleHistory.map(change => <li key={change.id}>{change.description}</li>)}</ol>
      </details>}{Boolean(order.recordedParts?.length) && <div><strong>Produtos registrados na intervenção</strong><ul>{order.recordedParts?.map((part,index)=><li key={index}>{part.quantity.toLocaleString("pt-BR")} × {part.name}</li>)}</ul></div>}</article>):<p>Nenhuma OS para esta seleção.</p>}{data.filteredOrderCount>data.orders.length && <p>Mostrando as cinco OS mais recentes desta seleção.</p>}</details>
    </>}
    {!!data.budgets?.length && <details><summary>Prévia dos orçamentos</summary>{pdfStatus && <p role="alert">{pdfStatus}</p>}{data.budgets.map(budget => <article key={budget.id}>
      <b>{budget.id}{budget.reference ? " · " + budget.reference : ""}</b>
      {budget.alternativeToBudgetId && <small>Alternativa ao orçamento {budget.alternativeToBudgetId}</small>}
      {budget.acceptanceAuthorization && <small>Empenho ou autorização do aceite: {budget.acceptanceAuthorization}</small>}
      <span>Total {currency(budget.total)} · {budget.paymentMethod || "Pagamento não informado"}</span>
      {!!budget.discount && <small>Desconto geral de {currency(budget.discount)}</small>}
      <small>{budget.validUntil ? "Válido até " + budget.validUntil.split("-").reverse().join("/") : "Validade não informada"}</small>
      {budget.installments.length > 0 && <small>{installments(budget.installments)}</small>}
      {budget.orderIds.length > 0 && <small>OS geradas: {budget.orderIds.join(" · ")}</small>}
      {!budget.scopeComplete && <p role="status">{budget.scopeIssue || "Confira o escopo do orçamento na Gestão."}</p>}
      <button type="button" disabled={pdfBusy || loadedFilter !== query || !budget.scopeComplete} onClick={() => void loadBudgetPdf(budget, false)}>Baixar PDF desta revisão</button>
      <button type="button" disabled={pdfBusy || loadedFilter !== query || !budget.scopeComplete} onClick={() => void loadBudgetPdf(budget, true)}>Visualizar PDF desta revisão</button>
      {loadedFilter === query && pdfPreview?.id === budget.id && pdfPreview.version === budget.version && <div>
        <iframe src={pdfPreview.url} title={"PDF do orçamento " + budget.id} style={{width:"100%",height:"min(65vh, 520px)",border:0}}/>
        <a href={pdfPreview.url} target="_blank" rel="noopener noreferrer">Abrir PDF em outra aba</a>
        <a href={pdfPreview.url} download={pdfPreview.filename}>Baixar PDF visualizado</a>
        <button type="button" onClick={() => setPdfPreview(null)}>Fechar prévia</button>
      </div>}
      {data.maySendBudget && <button type="button" disabled={pdfBusy || loadedFilter !== query || !budget.scopeComplete} onClick={() => void sendBudget(budget)}>Enviar esta revisão pelo WhatsApp</button>}
      <BudgetScope items={budget.scope.filter(item => !item.optional)}/>
      {loadedFilter === query && <CompareBudget revised={budget} history={data.budgetComparisonHistory || []}/>}
      {budget.scope.some(item => item.optional) && <section aria-label="Serviços opcionais">
        <b>Serviços opcionais · fora do total</b>
        <BudgetScope items={budget.scope.filter(item => item.optional)}/>
      </section>}
    </article>)}</details>}
    <details><summary>Equipamentos • até 5 registros</summary>{data.equipment.length?data.equipment.map(item=><article key={item.id}><b>{item.name||item.id}</b><span>{[item.brand,item.model,item.capacityBtus?`${item.capacityBtus} BTUs`:""].filter(Boolean).join(" • ")}</span>{item.serialNumber&&<small>Série: {item.serialNumber}</small>}</article>):<p>Nenhum equipamento disponível ao seu perfil.</p>}</details></>:<p>{data.ambiguous?"Mais de um cadastro usa este telefone. Confira o cliente em Ações no sistema.":"Cadastro não localizado para este telefone. Você pode consultar ou iniciar um cadastro."}</p>}<button onClick={onAction}>{data?.customer?"Consultar ou agendar atendimento":"Consultar ou cadastrar cliente"}</button></section>;
}
