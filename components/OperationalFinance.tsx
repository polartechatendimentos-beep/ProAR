"use client";
import {financialPortfolioTotals} from "@/lib/overdue-panel";
import FinanceIndicators from "./FinanceIndicators";
import MercadoPagoPanel from "./MercadoPagoPanel";
import { CollectionCadencePanel, RecurringContractPanel } from "./FinanceCollectionAndRecurring";
import {PrivateMaintenanceActivationReview} from "./PrivateMaintenanceActivationReview";
import {PRIVATE_PLAN_MODULE} from "@/lib/private-maintenance-plan-draft";
import {PrivateMaintenancePlanPreview} from "./PrivateMaintenancePlanPreview";
import type { CadenceCustomer } from "@/lib/collection-cadence";
import { useMemo, useRef, useState } from "react";
import { Plus, X, CheckCircle2, WalletCards, FileText, Search, ArrowDownLeft, ArrowUpRight, TrendingUp, Landmark, ReceiptText, LineChart, ShieldCheck, Clock3, MessageCircle, Repeat, type LucideIcon } from "lucide-react";
import { defaultFinancialAccounts, financialAccountBalance, type ErpRecord, type OperationalCommand } from "@/lib/operational-ledger";
import { cashFlowForecast } from "@/lib/cash-flow-forecast";
import { customerProfitRanking, orderMarginReport } from "@/lib/order-margin";
import {PROJECT_COST_MODULE,type ProjectCostRevision} from "@/lib/project-cost-control";
import {ContractCostControl} from "./ProjectCostControl";
import {ORDER_COST_MODULE,type OrderCostEntry} from "@/lib/order-cost-entries";
import {CompanyCostRates} from "./CompanyCostRates";
import {COST_RATE_MODULE,type CostRate} from "@/lib/company-cost-rates";
import {ProfitabilityPortfolioEvidence} from "./ProfitabilityPortfolioEvidence";
import {TechnicianProfitability} from "./TechnicianProfitability";
import {OrderBillingReconciliation} from "./OrderBillingReconciliation";
import {OrderCostEvidencePanel} from "./OrderCostEvidencePanel";
import { FinancePeriodAndStatement } from "@/components/FinancePeriodAndStatement";
import { monthlyCommissions } from "@/lib/commissions";
import { lateCharges, LATE_FINE_PERCENT, LATE_INTEREST_MONTHLY_PERCENT } from "@/lib/late-charges";
import { receiptHtml } from "@/lib/receipt-document";
import { monthlyDre } from "@/lib/monthly-dre";
import { profitabilityPortfolio } from "@/lib/profitability-derivation";
import { CurrencyInput } from "@/components/CurrencyInput";
import { centsToMoney, moneyToCents } from "@/lib/money-input";
import { formatBrazilDate } from "@/lib/date-format";
import type { ReportCompanyProfile } from "@/lib/report-company-profile";
import { notifyFeedback } from "@/lib/ui-feedback";
import { legacySettlementNeedsReview } from "@/lib/operational-review-queue";
import { useOnDemandAudit } from "@/components/useOnDemandAudit";

type Props = {onOpenVisit?:(id:string)=>void;planContext?:{companyId:string;stateRevision:number};billingDataStatus?:"synced"|"offline"|"pending";onSaveProjectCost?:(revision:ProjectCostRevision)=>Promise<boolean>; onSaveOrderCost?:(entry:OrderCostEntry)=>Promise<boolean>; onSaveCostRate?:(rate:CostRate)=>Promise<boolean>; customers?: CadenceCustomer[]; company: ReportCompanyProfile; records: ErpRecord[]; modules: Record<string, ErpRecord[]>; serviceOrders?: ErpRecord[]; onOpen: (title: string) => void; onOperation: (command: OperationalCommand) => Promise<void>; onIssueInvoice: (record: ErpRecord, number: string) => Promise<boolean> };
const money = (value: number) => centsToMoney(moneyToCents(value)).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const payable = (record: ErpRecord) => record.transactionType === "Pagar" || (record.transactionType !== "Receber" && /pagar|compra|fornecedor/i.test(`${record.name} ${record.category}`));
const financialOriginLabel = (record: ErpRecord) => {
  if (record.purchaseId) return `Origem: Compra ${record.purchaseId}`;
  if (record.serviceOrderId) return `Origem: OS ${record.serviceOrderId}`;
  if (record.saleId) return `Origem: Venda ${record.saleId}`;
  if (record.empenhoId) return `Origem: Empenho ${record.empenhoId}`;
  const raw=String(record.originKey || "");
  const match=raw.match(/^[PR]:(purchase|os|sale|empenho):([^:]+)(?::(\d+))?$/i);
  if(match){
    const labels:Record<string,string>={purchase:"Compra",os:"OS",sale:"Venda",empenho:"Empenho"};
    return `Origem: ${labels[match[1].toLowerCase()] || "Registro"} ${match[2]}${match[3] ? ` • Parcela ${match[3]}` : ""}`;
  }
  return record.id ? `Título: ${record.id}` : "Origem não informada";
};

export function OperationalFinance({ onOpenVisit,planContext,billingDataStatus,customers = [], company, records, modules, serviceOrders = [], onOpen, onOperation, onIssueInvoice, onSaveCostRate, onSaveOrderCost,onSaveProjectCost }: Props) {
  const [view, setView] = useState("Títulos");
  const [cashHorizon,setCashHorizon]=useState(90);
  const onDemandAudit = useOnDemandAudit(view === "Auditoria", (modules["Auditoria operacional"] || []) as Record<string, unknown>[]);
  const [filter, setFilter] = useState("Todos");
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState<{ action: string; record?: ErpRecord } | null>(null);
  const [data, setData] = useState<ErpRecord>({});
  const [saving, setSaving] = useState(false);
  const [reportBusy,setReportBusy]=useState(false);
  const [notice, setNotice] = useState("");
  const initialModalData=useRef("");
  const accounts = modules["Contas financeiras"]?.length ? modules["Contas financeiras"] : defaultFinancialAccounts();
  const ledger = modules["Razão financeiro"] || [];
  const reconciliations = modules["Conciliações"] || [];
  const outstanding = (record: ErpRecord) => /cancelad/i.test(record.status || "") ? 0 : centsToMoney(Math.max(0, moneyToCents(record.value) - moneyToCents(record.settledValue)));
  const visible = useMemo(() => records.filter(record => (filter === "Todos" || (filter === "Pagamentos" ? payable(record) : !payable(record))) && `${record.name ?? ""} ${record.client ?? ""} ${record.invoiceNumber ?? ""} ${record.originKey ?? ""}`.toLowerCase().includes(query.toLowerCase().trim())), [records, filter, query]);
  const legacyReview=records.filter(legacySettlementNeedsReview);
  const portfolio=financialPortfolioTotals(records);
  const openTotal = (pay:boolean)=>pay?portfolio.payable:portfolio.receivable;
  const incoming = centsToMoney(ledger.filter(item => moneyToCents(item.signedValue) > 0).reduce((sum, item) => sum + moneyToCents(item.signedValue), 0));
  const outgoing = centsToMoney(ledger.filter(item => moneyToCents(item.signedValue) < 0).reduce((sum, item) => sum - moneyToCents(item.signedValue), 0));
  const balance = accounts.reduce((sum, account) => sum + financialAccountBalance(account.id, ledger), 0);
  const today = new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const dueTodayTotal = records.filter(record => !/cancelad/i.test(record.status || "") && outstanding(record) > 0 && String(record.dueDate || record.date || "").slice(0,10) === today).reduce((sum,record) => sum + outstanding(record),0);
  const expectedRevenue = centsToMoney(records.filter(record=>!payable(record) && !/cancelad/i.test(record.status || "")).reduce((sum,record)=>sum+moneyToCents(record.value),0));
  const expectedExpense = centsToMoney(records.filter(record=>payable(record) && !/cancelad/i.test(record.status || "")).reduce((sum,record)=>sum+moneyToCents(record.value),0));
  const overdueReceivables = records.filter(record=>!payable(record) && outstanding(record)>0 && String(record.dueDate || record.date || "") < today).reduce((sum,record)=>sum+outstanding(record),0);
  const aging = [
    {label:"Vencido até 7 dias",min:0,max:7},
    {label:"Vencido 8–30 dias",min:8,max:30},
    {label:"Vencido acima de 30 dias",min:31,max:Number.POSITIVE_INFINITY},
  ].map(bucket=>({label:bucket.label,value:records.filter(record=>{
    if(payable(record)||outstanding(record)<=0)return false;
    const due=String(record.dueDate||record.date||"");
    if(!due||due>=today)return false;
    const days=Math.floor((new Date(today+"T12:00:00").getTime()-new Date(due+"T12:00:00").getTime())/86400000);
    return days>=bucket.min&&days<=bucket.max;
  }).reduce((sum,record)=>sum+outstanding(record),0)}));
  const forecastItems = records.filter(record=>!/cancelad/i.test(record.status || "") && outstanding(record)>0).map(record=>({id:String(record.id),date:String(record.dueDate||record.date||today).slice(0,10),amount:outstanding(record),direction:(payable(record)?"out":"in") as "in"|"out",status:"confirmed" as const,source:String(record.originKey||record.id)}));
  const forecast = cashFlowForecast(forecastItems,today);
  // The adjustable 30/60/90-day preview uses only dated outstanding titles, never generated sample amounts.
  const horizonDate=(days:number)=>{const d=new Date(today+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);};
  const datedTitles=records.filter(record=>outstanding(record)>0&&/^\d{4}-\d{2}-\d{2}$/.test(String(record.dueDate||record.date||"").slice(0,10)));
  const dailyCash=Array.from({length:cashHorizon},(_,index)=>{
    const date=horizonDate(index),items=datedTitles.filter(record=>String(record.dueDate||record.date).slice(0,10)===date);
    return {date,receivable:items.filter(record=>!payable(record)).reduce((sum,record)=>sum+outstanding(record),0),payable:items.filter(payable).reduce((sum,record)=>sum+outstanding(record),0)};
  });
  const cashChart=cashHorizon===30?dailyCash:dailyCash.filter((_,i)=>i%7===0).map((first,i)=>({date:first.date,receivable:dailyCash.slice(i*7,i*7+7).reduce((sum,x)=>sum+x.receivable,0),payable:dailyCash.slice(i*7,i*7+7).reduce((sum,x)=>sum+x.payable,0)}));
  const cashMax=Math.max(1,...cashChart.flatMap(item=>[item.receivable,item.payable]));
  const upcomingReceivables=datedTitles.filter(record=>!payable(record)&&String(record.dueDate||record.date).slice(0,10)>=today&&String(record.dueDate||record.date).slice(0,10)<=horizonDate(7)).sort((a,b)=>String(a.dueDate||a.date).localeCompare(String(b.dueDate||b.date)));

  const profitability=useMemo(()=>profitabilityPortfolio([...serviceOrders,...(modules.Obras||[]),...(modules.Vendas||[])]),[modules,serviceOrders]);
  const monthStart=`${today.slice(0,7)}-01`;
  const marginReport=(()=>{const since=new Date(today+"T12:00:00Z");since.setUTCDate(since.getUTCDate()-90);return orderMarginReport(serviceOrders,modules.Produtos||[],since.toISOString().slice(0,10),records);})();
  const commissions=monthlyCommissions({orders:serviceOrders,sales:modules.Vendas||[],employees:modules.Funcionários||[],financial:records,ledger:modules["Razão financeiro"]||[],today,month:today.slice(0,7)});
  const dre=monthlyDre(records,new Date(today+"T12:00:00Z"),6);
  const ownerSummary=(()=>{
    const settledInMonth=(kind:"in"|"out")=>records.filter(record=>kind==="out"?payable(record):!payable(record)).flatMap(record=>{const reversed=new Set(((record.reversalHistory as ErpRecord[]|undefined)||[]).map(item=>String(item.settlementId||"")));return ((record.settlementHistory as ErpRecord[]|undefined)||[]).filter(entry=>!reversed.has(String(entry.id||""))&&String(entry.paymentDate||"")>=monthStart);}).reduce((sum,entry)=>sum+(Number(entry.value)||0),0);
    const billed=records.filter(record=>!payable(record)&&!/cancelad/i.test(record.status||"")&&String(record.date||record.createdAt||"").slice(0,10)>=monthStart).reduce((sum,record)=>sum+(Number(record.value)||0),0);
    const concluded=serviceOrders.filter(order=>/conclu/i.test(String(order.status||""))&&String(order.date||"")>=monthStart);
    const concludedValue=concluded.reduce((sum,order)=>sum+(Number(order.total)||0),0);
    return {billed,received:settledInMonth("in"),paid:settledInMonth("out"),receivable:openTotal(false),orders:concluded.length,ticket:concluded.length?concludedValue/concluded.length:0};
  })();
  const kpis: [string, number, LucideIcon, string][] = [
    ["A RECEBER", openTotal(false), ArrowDownLeft, "receivable"],
    ["VENCE HOJE", dueTodayTotal, Clock3, "due-today"],
    ["A PAGAR", openTotal(true), ArrowUpRight, "payable"],
    ["ENTRADAS NO RAZÃO", incoming, TrendingUp, "income"],
    ["SALDO DAS CONTAS", balance, Landmark, "balance"],
  ];
  const tabs: [string, LucideIcon][] = [
    ["Títulos", ReceiptText], ["Cobrança", MessageCircle], ["Recorrência", Repeat], ["Fluxo de caixa", LineChart], ["Gestão", TrendingUp],
    ["Contas e razão", Landmark], ["Auditoria", ShieldCheck],
  ];
  const open = (action: string, record?: ErpRecord) => {
    setNotice(""); setModal({ action, record });
    const initial = { principal: record ? Number(outstanding(record).toFixed(2)) : 0, interest: 0, discount: 0, method: "Pix", accountId: accounts.find(item => item.status === "Ativo")?.id || "BANK", paymentDate: new Date().toISOString().slice(0, 10), competenceDate: record?.competenceDate || record?.date || new Date().toISOString().slice(0, 10), dueDate: record?.dueDate || record?.date || new Date().toISOString().slice(0, 10), reason: "", openingBalance: 0, type: "Banco" };
    setData(initial); initialModalData.current=JSON.stringify(initial);
  };
  const closeModal = () => {
    if(saving)return;
    if(modal && JSON.stringify(data)!==initialModalData.current && !window.confirm("Você tem dados não salvos. Deseja realmente fechar sem salvar?"))return;
    setModal(null);
  };
  const submit = async () => {
    if (!modal || saving) return;
    setSaving(true);
    try {
      if (modal.action === "invoice") {
        if (!String(data.invoiceNumber || "").trim()) throw new Error("Informe o número da NF.");
        if (!await onIssueInvoice(modal.record!, data.invoiceNumber.trim())) throw new Error("Não foi possível confirmar o faturamento.");
      } else {
        await onOperation({ idempotencyKey: crypto.randomUUID(), action: modal.action, recordId: modal.record?.id, expectedRecord: modal.record, data });
      }
      const amount=centsToMoney(moneyToCents(data.principal)+moneyToCents(data.interest)-moneyToCents(data.discount));
      const feedback = modal.action==="settle"
        ? {title:"Baixa confirmada",message:`Baixa de ${money(amount)} confirmada com sucesso.`,tone:"success" as const,actions:modal.record?[{label:"Ver histórico",onClick:()=>setModal({action:"history",record:modal.record})}]:undefined}
        : modal.action==="reverse"
          ? {title:"Estorno registrado",message:"Pagamento estornado com sucesso. Saldo recalculado.",tone:"success" as const}
          : modal.action==="dates"
            ? {title:"Vencimento atualizado",message:"Datas e competência foram atualizadas com sucesso.",tone:"change" as const}
            : modal.action==="invoice"
              ? {title:"Faturamento atualizado",message:"Documento fiscal associado ao título.",tone:"change" as const}
              : {title:"Operação confirmada",message:"Alteração registrada com sucesso no banco e na auditoria.",tone:"success" as const};
      notifyFeedback(feedback);
      setModal(null); setNotice("");
    } catch (error) { const message=error instanceof Error ? error.message : "Operação não confirmada."; setNotice(message); notifyFeedback({title:"Operação não confirmada",message,tone:"error"}); }
    finally { setSaving(false); }
  };
  const field = (key: string, value: string | number) => setData(current => ({ ...current, [key]: value }));
  const downloadReport=async()=>{
    setReportBusy(true);setNotice("");
    try{
      const {buildCompanySummaryPdf}=await import("@/lib/company-report-pdf");
      let columns=["Indicador","Valor"], rows:string[][]=[];
      const context=[{label:"Seção",value:view}];
      if(view==="Títulos"){
        context.push({label:"Tipo",value:filter},{label:"Busca",value:query.trim()||"Sem busca"});
        columns=["Título / cliente","Vencimento","Saldo em aberto","Situação"];
        rows=visible.map(record=>[[record.name,record.client].filter(Boolean).join(" • "),formatBrazilDate(record.dueDate||record.date),money(outstanding(record)),String(record.status||"—")]);
      }else if(view==="Fluxo de caixa"){
        rows=[["Receitas previstas",money(openTotal(false))],["Despesas previstas",money(openTotal(true))],["Entradas efetivas",money(incoming)],["Saídas efetivas",money(outgoing)],["Saldo realizado",money(balance)],...forecast.map(item=>[`Projeção ${item.days} dias`,money(item.total)])];
      }else if(view==="Gestão"){
        rows=[["Receitas lançadas",money(expectedRevenue)],["Despesas lançadas",money(expectedExpense)],["Resultado previsto",money(expectedRevenue-expectedExpense)],["Resultado realizado no razão",money(incoming-outgoing)],["Receita operacional",money(profitability.revenue)],["Custos identificados",money(profitability.totalCost)],["Resultado operacional",money(profitability.profit)],["Margem real",profitability.margin.toLocaleString("pt-BR",{maximumFractionDigits:1})+"%"],["Total vencido a receber",money(overdueReceivables)],...aging.map(item=>[item.label,money(item.value)])];
      }else if(view==="Contas e razão"){
        columns=["Data / conta","Movimento","Origem","Valor"];
        rows=[...accounts.map(account=>[String(account.name),"Saldo da conta","—",money(financialAccountBalance(account.id,ledger))]),...ledger.map(item=>[[formatBrazilDate(item.date||item.createdAt),accounts.find(account=>account.id===item.accountId)?.name||item.accountId].filter(Boolean).join(" • "),String(item.description||item.type||item.name||"—"),financialOriginLabel(item),money(item.signedValue)])];
      }else{
        columns=["Data","Usuário","Registro","Motivo"];
        rows=[...(onDemandAudit.records as typeof modules["Auditoria operacional"])].reverse().filter(item=>["Financeiro","Contas financeiras","Conciliações"].includes(item.module)).map(item=>[formatBrazilDate(item.createdAt),String(item.displayName||item.user||"—"),[item.module,item.recordId].filter(Boolean).join(" • "),String(item.reason||"—")]);
      }
      buildCompanySummaryPdf({company,title:`Financeiro • ${view}`,context,columns,rows,rowTitle:view}).save("relatorio-financeiro-proar.pdf");
    }catch{setNotice("Não foi possível gerar o relatório financeiro. Tente novamente.");}
    finally{setReportBusy(false);}
  };
  return <section className="module-page financial-module">
    <div className="management-hero"><div><span className="section-kicker"><WalletCards size={12}/> CONTROLE FINANCEIRO</span><p>Baixas, estornos, contas e documentos com rastreabilidade.</p></div><div className="management-actions"><button type="button" className="outline-btn" disabled={reportBusy} onClick={()=>void downloadReport()}><FileText size={14}/> {reportBusy?"Gerando PDF…":"Relatório em PDF"}</button><button className="primary-btn" onClick={() => onOpen("Novo registro • Financeiro")}><Plus size={15}/> Novo lançamento</button></div></div>
    {notice && <div className="public-contract-message" role="status">{notice}</div>}
    <div className="finance-kpis finance-kpis-remodeled">{kpis.map(([label,total,Icon,tone]) => <article key={String(label)} className={`finance-kpi ${tone}`} data-negative={Number(total)<0?"true":undefined}><div><small>{label}</small><strong>{money(Number(total))}</strong><span>{label === "VENCE HOJE" ? "Contas a pagar e receber vencem hoje" : ledger.length ? "Movimentações registradas" : "Razão disponível após a primeira operação confirmada"}</span></div><i><Icon size={20}/></i></article>)}</div>
    <div className="finance-navigation"><nav className="management-tabs finance-main-tabs" aria-label="Áreas do financeiro">{tabs.map(([tab,Icon]) => <button key={String(tab)} className={view === tab ? "active" : ""} aria-current={view === tab ? "page" : undefined} onClick={() => setView(String(tab))}><Icon size={15}/>{String(tab)}</button>)}</nav>{view === "Títulos" && <div className="finance-filter-tools"><nav className="management-tabs finance-sub-tabs">{["Todos","Recebimentos","Pagamentos"].map(tab => <button key={tab} className={filter === tab ? "active" : ""} onClick={() => setFilter(tab)}>{tab}</button>)}</nav><label className="finance-search"><Search size={14}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Filtrar por NF, cliente, origem..." /></label></div>}</div>
    {view==="Cobrança"&&<CollectionCadencePanel records={records} customers={customers} companyName={String(company.tradeName || company.name || company.legalName || "")}/>}
    {view==="Recorrência"&&<><PrivateMaintenancePlanPreview key={planContext?.companyId||"preview"} customers={customers} titles={records} orders={serviceOrders} pmoc={modules.PMOC||[]} manager={planContext&&billingDataStatus?{...planContext,dataStatus:billingDataStatus,records:modules[PRIVATE_PLAN_MODULE]||[],onOperation}:undefined}/>{planContext&&billingDataStatus&&<PrivateMaintenanceActivationReview key={planContext.companyId} {...planContext} dataStatus={billingDataStatus} customers={customers} orders={serviceOrders} modules={modules} onOperation={onOperation} onOpenVisit={onOpenVisit}/>}<RecurringContractPanel customers={customers} onOperation={onOperation}/></>}
    {view==="Fluxo de caixa"&&<section className="premium-finance-overview" aria-label="Previsão de caixa com títulos registrados"><article className="panel premium-finance-chart"><header><div><span className="section-kicker"><LineChart size={15}/> PREVISÃO FINANCEIRA</span><h3>Fluxo de caixa • próximos {cashHorizon} dias</h3><p>Valores em aberto por vencimento, sem títulos sem data ou cancelados. {cashHorizon>30?"Gráfico por semana; detalhes diários abaixo.":"Gráfico diário."}</p><label>Período <select aria-label="Período do fluxo de caixa" value={cashHorizon} onChange={e=>setCashHorizon(Number(e.target.value))}>{[30,60,90].map(days=><option key={days} value={days}>{days} dias</option>)}</select></label></div></header><div className="premium-chart-legend"><span data-proar-tone="emerald"><i/> Recebimentos previstos</span><span data-proar-tone="rose"><i/> Pagamentos previstos</span></div>{dailyCash.some(item=>item.receivable||item.payable)?<div className="premium-cash-chart"><div className="premium-cash-axis"><span>{money(cashMax)}</span><span>{money(cashMax/2)}</span><span>R$ 0</span></div><div className="premium-cash-plot" style={{gridTemplateColumns:`repeat(${cashChart.length},minmax(6px,1fr))`}}>{cashChart.map((item,index)=><div key={item.date} className="premium-cash-day" title={(cashHorizon>30?"Semana iniciada em ":"")+formatBrazilDate(item.date)+" · A receber "+money(item.receivable)+" · A pagar "+money(item.payable)}><div className="premium-cash-pair"><i data-kind="in" style={{height:(item.receivable/cashMax*100)+"%"}}/><i data-kind="out" style={{height:(item.payable/cashMax*100)+"%"}}/></div>{index%(cashHorizon===30?7:2)===0&&<small>{item.date.slice(8)}/{item.date.slice(5,7)}</small>}</div>)}</div></div>:<div className="linked-empty"><LineChart size={27}/><p>Nenhum título com vencimento nos próximos {cashHorizon} dias.</p></div>}<details className="premium-cash-data"><summary>Consultar valores diários</summary><div className="table-wrap"><table><thead><tr><th>Data</th><th>A receber</th><th>A pagar</th></tr></thead><tbody>{dailyCash.map(item=><tr key={item.date}><td>{formatBrazilDate(item.date)}</td><td>{money(item.receivable)}</td><td>{money(item.payable)}</td></tr>)}</tbody></table></div></details></article><article className="panel premium-receivables"><header><span className="section-kicker"><Clock3 size={15}/> PRÓXIMOS VENCIMENTOS</span><h3>Contas a receber • 7 dias</h3><strong>{money(upcomingReceivables.reduce((sum,record)=>sum+outstanding(record),0))}</strong></header>{upcomingReceivables.length?<ul>{upcomingReceivables.slice(0,6).map(record=><li key={record.id}><div><b>{record.client||record.name||"Título sem descrição"}</b><small>{formatBrazilDate(record.dueDate||record.date)}</small></div><strong>{money(outstanding(record))}</strong></li>)}</ul>:<p className="linked-empty">Nenhum recebimento previsto para o período.</p>}<button className="outline-btn" type="button" onClick={()=>{setView("Títulos");setFilter("Recebimentos");setQuery("");}}>Ver todos os recebimentos</button></article></section>}
    {view === "Títulos" && <><MercadoPagoPanel/>{legacyReview.length>0&&<section className="panel finance-legacy-review"><div className="panel-head"><div><h3>{legacyReview.length} título(s) com saldo legado sem baixa detalhada</h3><p>Compare os comprovantes e o histórico. Não registre nova baixa ou estorno somente por esse aviso.</p></div></div><div className="workday-list">{legacyReview.map(record=><button type="button" key={record.id} onClick={()=>{setModal({action:"history",record});setData({});}}><span><b>{record.name || record.id}</b><small>Liquidado: {money(record.settledValue)}</small></span><span className="finance-legacy-action"><FileText size={15} aria-hidden="true"/> Revisar histórico</span></button>)}</div></section>}<div className="panel finance-titles-panel"><div className="w-full overflow-x-auto min-w-0 table-wrap finance-titles-wrap"><table className="finance-titles-table"><thead><tr><th>DESCRIÇÃO / ORIGEM</th><th>TIPO</th><th>COMPETÊNCIA</th><th>VENCIMENTO</th><th>VALOR</th><th>LIQUIDADO / RESTANTE</th><th>SITUAÇÃO</th><th>AÇÕES</th></tr></thead><tbody>{visible.map(record => <tr key={record.id}><td><strong>{record.name}</strong><small className="table-description">{record.client} {record.invoiceNumber ? `• NF ${record.invoiceNumber}` : ""}</small><small className="finance-origin-label">{financialOriginLabel(record)}</small></td><td>{payable(record) ? "A pagar" : "A receber"}</td><td>{formatBrazilDate(record.competenceDate || record.date)}</td><td>{formatBrazilDate(record.dueDate || record.date)}</td><td>{money(record.value)}</td><td><div className="finance-settlement-values"><span><small>Liquidado</small><strong>{money(record.settledValue)}</strong></span><span><small>Restante</small><strong>{money(outstanding(record))}</strong></span>{!payable(record)&&(()=>{const late=lateCharges(outstanding(record),String(record.dueDate||record.date||""),today);return late?<span className="finance-late-charges" title={`Multa ${LATE_FINE_PERCENT}% (${money(late.fine)}) + juros ${LATE_INTEREST_MONTHLY_PERCENT}% ao mês por ${late.days} dia(s) (${money(late.interest)})`}><small>Atualizado ({late.days}d)</small><strong>{money(late.updated)}</strong></span>:null;})()}</div></td><td><span className="finance-title-status">{record.status || "Em aberto"}</span></td><td><div className="finance-row-actions">
          {record.status === "Pronto para faturar" ? <button type="button" className="settle-button" onClick={() => open("invoice",record)}>Emitir NF</button> : outstanding(record) > 0 ? <button type="button" className="settle-button" onClick={() => open("settle",record)}>Dar baixa</button> : <span className="finance-settled-label">Quitado</span>}{!payable(record)&&(((record.settlementHistory as ErpRecord[]|undefined)||[]).length>0)&&<button type="button" className="outline-btn compact" title="Recibo do último recebimento" onClick={()=>{const history=((record.settlementHistory as ErpRecord[]|undefined)||[]);const reversed=new Set(((record.reversalHistory as ErpRecord[]|undefined)||[]).map(item=>String(item.settlementId||"")));const last=[...history].reverse().find(item=>!reversed.has(String(item.id||"")));if(!last)return;const html=receiptHtml({company:{name:company?.tradeName||company?.legalName||company?.name||"Empresa",doc:company?.cnpj?`CNPJ ${company.cnpj}`:"",city:company?.city,phone:company?.phone},record,settlement:last});const win=window.open("","_blank","noopener=no,width=820,height=900");if(!win){window.alert("Permita pop-ups para abrir o recibo.");return;}win.document.open();win.document.write(html);win.document.close();}}>Recibo</button>}
          <details className="finance-row-menu"><summary aria-label={`Mais ações para o título ${record.name}`} title="Mais ações"><span aria-hidden="true">⋯</span></summary><div className="finance-row-menu__items">
          <button type="button" onClick={event=>{open("history",record);event.currentTarget.closest("details")?.removeAttribute("open");}}>Histórico de estorno</button>
          <button type="button" onClick={event=>{open("dates",record);event.currentTarget.closest("details")?.removeAttribute("open");}}>Prorrogar vencimento</button>
          {!/cancelad/i.test(record.status || "") && <button type="button" onClick={event=>{open("cancel",record);event.currentTarget.closest("details")?.removeAttribute("open");}}>Cancelar título</button>}
        </div></details></div></td></tr>)}</tbody></table></div>{!visible.length && <p className="linked-empty">Nenhum título neste filtro.</p>}</div></>}
    {view === "Fluxo de caixa" && <div className="panel erp-card"><h3>Previsto e realizado</h3><div className="finance-kpis finance-kpis-remodeled">{forecast.map(item=><article className="finance-kpi balance" data-negative={item.total<0?"true":undefined} key={item.days}><div><small>PROJEÇÃO {item.days} DIAS</small><strong>{money(item.total)}</strong><span>Entradas menos saídas em aberto</span></div></article>)}</div>{[["Receitas previstas",openTotal(false)],["Despesas previstas",openTotal(true)],["Entradas efetivas",incoming],["Saídas efetivas",outgoing],["Saldo realizado",balance]].map(([label,value]) => <div className="erp-balance-row" key={String(label)}><span>{label}</span><strong>{money(Number(value))}</strong></div>)}<p>Estornos aparecem como movimentos compensatórios. Saldos legados permanecem identificados no razão.</p></div>}
    {view === "Gestão" && <section className="panel erp-card owner-summary" aria-label="Resumo do mês para o dono"><h3>Resumo do mês</h3><div className="finance-kpis finance-kpis-remodeled">{([["Faturado no mês",ownerSummary.billed],["Recebido no mês",ownerSummary.received],["Pago no mês",ownerSummary.paid],["A receber em aberto",ownerSummary.receivable],["Ticket médio das OS",ownerSummary.ticket]] as [string,number][]).map(([label,value])=><article className="finance-kpi" key={label}><div><small>{label.toUpperCase()}</small><strong>{money(value)}</strong></div></article>)}<article className="finance-kpi"><div><small>OS CONCLUÍDAS NO MÊS</small><strong>{ownerSummary.orders}</strong></div></article></div></section>}
    {view === "Gestão" && <section className="panel erp-card"><h3>DRE mensal (regime de caixa)</h3><div className="w-full overflow-x-auto min-w-0 table-wrap"><table><thead><tr><th>CATEGORIA</th>{dre.months.map(month=><th key={month}>{new Date(`${month}-15T12:00:00Z`).toLocaleDateString("pt-BR",{month:"short",year:"2-digit"})}</th>)}</tr></thead><tbody>{dre.lines.map(line=><tr key={line.kind+line.label}><td>{line.kind==="Despesa"?"(−) ":""}{line.label}</td>{line.values.map((value,index)=><td key={index}>{value?money(value):"—"}</td>)}</tr>)}<tr><td><b>Receitas</b></td>{dre.revenue.map((value,index)=><td key={index}><b>{money(value)}</b></td>)}</tr><tr><td><b>Despesas</b></td>{dre.expense.map((value,index)=><td key={index}><b>{money(value)}</b></td>)}</tr><tr><td><b>Resultado</b></td>{dre.result.map((value,index)=><td key={index} data-status-tone={value<0?"danger":"success"}><b>{money(value)}</b></td>)}</tr></tbody></table></div><p>Soma das baixas efetivas de cada mês, pela data do pagamento; baixas estornadas ficam de fora. A categoria é a do título.</p></section>}
    {view === "Gestão" && <FinanceIndicators records={records} today={today}/>}
    {view === "Gestão" && <FinancePeriodAndStatement modules={modules} records={records} customers={customers} companyName={company?.tradeName||company?.legalName||"Empresa"} today={today} onOperation={onOperation}/>}
    {view === "Gestão" && (()=>{const since=new Date(today+"T12:00:00Z");since.setUTCFullYear(since.getUTCFullYear()-1);const ranking=customerProfitRanking(serviceOrders,modules.Produtos||[],since.toISOString().slice(0,10),records);return <section className="panel erp-card"><h3>Lucro por cliente (12 meses)</h3>{ranking.length?<div className="w-full overflow-x-auto min-w-0 table-wrap"><table><thead><tr><th>CLIENTE</th><th>OS</th><th>RECEITA</th><th>LUCRO</th><th>MARGEM</th></tr></thead><tbody>{ranking.map(row=><tr key={row.client}><td>{row.client}</td><td>{row.orders}</td><td>{money(row.revenue)}</td><td><b>{money(row.profit)}</b></td><td data-status-tone={row.margin!==null&&row.margin<20?"danger":row.margin!==null&&row.margin<40?"warning":"success"}>{row.margin===null?"—":`${row.margin.toLocaleString("pt-BR")}%`}</td></tr>)}</tbody></table></div>:<p>Nenhuma OS concluída com valor nos últimos 12 meses.</p>}</section>;})()}
    {view === "Gestão" && <section className="panel erp-card"><h3>Comissões do mês</h3>{commissions.length?<div className="w-full overflow-x-auto min-w-0 table-wrap"><table><thead><tr><th>PESSOA</th><th>FUNÇÃO</th><th>LANÇAMENTOS</th><th>BASE</th><th>%</th><th>PREVISTA</th><th>AGUARDA PAGAMENTO</th><th>ELEGÍVEL POR BAIXAS NO MÊS</th></tr></thead><tbody>{commissions.map(row=><tr key={row.role+row.person}><td>{row.person}</td><td>{row.role}</td><td>{row.count}</td><td>{money(row.base)}</td><td>{row.missingRate?<small className="table-description">Sem % no cadastro do funcionário</small>:`${row.rate.toLocaleString("pt-BR")}%`}</td><td>{money(row.commission)}</td><td data-status-tone="warning">{money(row.pendingCommission)}</td><td data-status-tone="success"><b>{money(row.eligibleCommission)}</b><small className="table-description">{row.eligibleCount} pagamento(s) integral(is)</small></td></tr>)}</tbody><tfoot><tr><td colSpan={5}><b>Total</b></td><td><b>{money(commissions.reduce((sum,row)=>sum+row.commission,0))}</b></td><td><b>{money(commissions.reduce((sum,row)=>sum+row.pendingCommission,0))}</b></td><td><b>{money(commissions.reduce((sum,row)=>sum+row.eligibleCommission,0))}</b></td></tr></tfoot></table></div>:<p>Nenhuma OS concluída ou venda confirmada no mês com responsável definido.</p>}<p>Previsão: produção do mês. Elegível: pagamento integral comprovado por baixas e razão financeiro, sem estorno; inclui serviços de meses anteriores quitados neste mês. Sem evidência de recebimento, a comissão não é liberada. O percentual é o do cadastro atual; a revisão do gestor antecede qualquer pagamento. Nenhum lançamento é gerado por esta tela.</p></section>}
    {view === "Gestão" && <CompanyCostRates rows={modules[COST_RATE_MODULE]||[]} onSave={onSaveCostRate}/>}
    {view === "Gestão" && (modules.Certames||[]).length>0 && <ContractCostControl contracts={modules.Certames||[]} orders={serviceOrders} products={modules.Produtos||[]} services={modules.Serviços||[]} stock={modules["Livro de estoque"]||[]} costEntries={modules[ORDER_COST_MODULE]||[]} rows={modules[PROJECT_COST_MODULE]||[]} onSave={onSaveProjectCost}/>}
    {view === "Gestão" && <ProfitabilityPortfolioEvidence costEntries={modules[ORDER_COST_MODULE]||[]} orders={serviceOrders} products={modules.Produtos||[]} services={modules.Serviços||[]} ledger={modules["Livro de estoque"]||[]} tenders={modules.Certames||[]}/>}
    {view === "Gestão" && <TechnicianProfitability orders={serviceOrders} employees={modules.Funcionários||[]} products={modules.Produtos||[]} services={modules.Serviços||[]} ledger={modules["Livro de estoque"]||[]} costEntries={modules[ORDER_COST_MODULE]||[]}/>}
    {view === "Gestão" && billingDataStatus&&<OrderBillingReconciliation orders={serviceOrders} customers={customers as unknown as Record<string,unknown>[]} modules={modules} dataStatus={billingDataStatus} onReview={onOperation}/>}
    {view === "Gestão" && <OrderCostEvidencePanel costEntries={modules[ORDER_COST_MODULE]||[]} onSaveCost={onSaveOrderCost} orders={serviceOrders} products={modules.Produtos||[]} services={modules.Serviços||[]} ledger={modules["Livro de estoque"]||[]}/>}
    {view === "Gestão" && <section className="panel erp-card"><h3>Margem por OS (últimos 90 dias)</h3><div className="erp-balance-row"><span>Receita das OS concluídas</span><strong>{money(marginReport.revenue)}</strong></div><div className="erp-balance-row"><span>Lucro estimado</span><strong>{money(marginReport.profit)}</strong></div><div className="erp-balance-row"><span>Margem média</span><strong>{marginReport.margin===null?"—":`${marginReport.margin.toLocaleString("pt-BR")}%`}</strong></div>{marginReport.rows.length?<div className="w-full overflow-x-auto min-w-0 table-wrap"><table><thead><tr><th>OS</th><th>CLIENTE</th><th>DATA</th><th>COBRADO</th><th>MATERIAL</th><th>OUTROS CUSTOS</th><th>LUCRO</th><th>MARGEM</th></tr></thead><tbody>{marginReport.rows.slice(0,30).map(row=><tr key={row.id}><td>{row.id}</td><td>{row.client}</td><td>{row.date.split("-").reverse().join("/")}</td><td>{money(row.revenue)}</td><td>{money(row.materials)}{row.missingCost&&<small className="table-description">Produto sem custo cadastrado</small>}</td><td>{money(row.otherCosts)}</td><td>{money(row.profit)}</td><td data-status-tone={row.margin!==null&&row.margin<20?"danger":row.margin!==null&&row.margin<40?"warning":"success"}>{row.margin===null?"—":`${row.margin.toLocaleString("pt-BR")}%`}</td></tr>)}</tbody></table></div>:<p>Nenhuma OS concluída com valor nos últimos 90 dias.</p>}<p>Material pelo custo médio do produto; deslocamento, mão de obra e comissão entram quando lançados na OS. As de menor margem aparecem primeiro.</p></section>}
    {view === "Gestão" && <div className="finance-management-grid">
      <article className="panel erp-card"><h3>DRE gerencial simplificada</h3><div className="erp-balance-row"><span>Receitas lançadas</span><strong>{money(expectedRevenue)}</strong></div><div className="erp-balance-row"><span>Despesas lançadas</span><strong>{money(expectedExpense)}</strong></div><div className="erp-balance-row"><span>Resultado previsto</span><strong>{money(expectedRevenue-expectedExpense)}</strong></div><div className="erp-balance-row"><span>Resultado realizado no razão</span><strong>{money(incoming-outgoing)}</strong></div><p>Visão gerencial baseada exclusivamente nos títulos e movimentos registrados no ProAR.</p></article>
      <article className="panel erp-card"><h3>Rentabilidade real</h3><div className="erp-balance-row"><span>Receita operacional</span><strong>{money(profitability.revenue)}</strong></div><div className="erp-balance-row"><span>Custos identificados</span><strong>{money(profitability.totalCost)}</strong></div><div className="erp-balance-row"><span>Resultado operacional</span><strong>{money(profitability.profit)}</strong></div><div className="erp-balance-row"><span>Margem real</span><strong>{profitability.margin.toLocaleString("pt-BR",{maximumFractionDigits:1})}%</strong></div><p>Considera os custos registrados nas OS, obras e vendas. Campos ainda não informados permanecem zerados e não são estimados.</p></article>
      <article className="panel erp-card"><h3>Inadimplência</h3><div className="erp-balance-row"><span>Total vencido a receber</span><strong>{money(overdueReceivables)}</strong></div>{aging.map(item=><div className="erp-balance-row" key={item.label}><span>{item.label}</span><strong>{money(item.value)}</strong></div>)}</article>
    </div>}
    {view === "Contas e razão" && <><div className="panel erp-card"><div className="panel-head"><h3>Contas financeiras</h3><button className="primary-btn" onClick={() => open("account")}>Nova conta</button></div>{accounts.map(account => <div className="erp-balance-row" key={account.id}><span>{account.name} • {account.type}</span><strong>{money(financialAccountBalance(account.id,ledger))}</strong></div>)}</div><div className="panel"><div className="w-full overflow-x-auto min-w-0 table-wrap"><table><thead><tr><th>DATA</th><th>CONTA</th><th>MOVIMENTO</th><th>ORIGEM</th><th>VALOR</th><th>USUÁRIO</th><th>CONCILIAÇÃO</th></tr></thead><tbody>{[...ledger].reverse().map(item => <tr key={item.id}><td>{item.paymentDate || item.createdAt?.slice(0,10)}</td><td>{accounts.find(account => account.id === item.accountId)?.name}</td><td>{item.name}<small className="table-description">{item.reason}</small></td><td>{item.titleId || "Abertura"}</td><td>{money(item.signedValue)}</td><td>{item.user}</td><td>{reconciliations.some(record => record.movementId === item.id) ? reconciliations.find(record => record.movementId === item.id)?.reference : <button className="outline-btn" onClick={() => { open("reconcile"); setData({ movementId:item.id, accountId:item.accountId, reference:"", date:new Date().toISOString().slice(0,10) }); }}>Conciliar</button>}</td></tr>)}</tbody></table></div></div></>}
    {view === "Auditoria" && onDemandAudit.loading && <p className="sync-note" role="status">Carregando a auditoria…</p>}{view === "Auditoria" && <div className="panel"><div className="w-full overflow-x-auto min-w-0 table-wrap"><table><thead><tr><th>DATA</th><th>USUÁRIO</th><th>REGISTRO</th><th>MOTIVO</th><th>ALTERAÇÕES</th></tr></thead><tbody>{[...(onDemandAudit.records as typeof modules["Auditoria operacional"])].reverse().filter(item => ["Financeiro","Contas financeiras","Conciliações"].includes(item.module)).map(item => <tr key={item.id}><td>{new Date(item.createdAt).toLocaleString("pt-BR")}</td><td>{item.displayName || item.user}</td><td>{item.module} • {item.recordId}</td><td>{item.reason}</td><td><details><summary>Valores anteriores e novos</summary><pre className="erp-audit-data">{JSON.stringify(item.changes,null,2)}</pre></details></td></tr>)}</tbody></table></div></div>}
    {modal && <div className="modal-layer" role="dialog" aria-modal="true" aria-label="Operação financeira"><button className="modal-backdrop" disabled={saving} onClick={closeModal} aria-label="Fechar"/><div className="modal settlement-modal"><div className="modal-head"><div><span>FINANCEIRO • HISTÓRICO PRESERVADO</span><h2>{modal.record?.name || "Conta / conciliação"}</h2></div><button disabled={saving} onClick={closeModal} aria-label="Fechar"><X size={18}/></button></div><div className="settlement-form">
      {modal.action === "settle" && <>{[["principal","Principal liquidado"],["interest","Juros / multa"],["discount","Desconto"]].map(([key,label]) => <label key={key}>{label}<CurrencyInput aria-label={label} value={Number(data[key] || 0)} onValueChange={value => field(key,value)}/></label>)}<label>Data de pagamento<input type="date" value={data.paymentDate} onChange={event => field("paymentDate",event.target.value)}/></label><label>Forma<select value={data.method} onChange={event => field("method",event.target.value)}>{["Pix","Boleto","Cartão de crédito","Cartão de débito","Dinheiro","Transferência"].map(value => <option key={value}>{value}</option>)}</select></label><label>Conta<select value={data.accountId} onChange={event => field("accountId",event.target.value)}>{accounts.filter(item => item.status === "Ativo").map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><div className="settlement-total"><span>VALOR EFETIVO EM CAIXA</span><strong>{money(centsToMoney(moneyToCents(data.principal)+moneyToCents(data.interest)-moneyToCents(data.discount)))}</strong></div></>}
      {modal.action === "history" && <div className="erp-history">{(modal.record?.settlementHistory || []).map((entry: ErpRecord) => { const reversed = (modal.record?.reversalHistory || []).find((item: ErpRecord) => item.settlementId === entry.id); return <article key={entry.id}><b>{money(entry.value)} • {entry.method}</b><p>{entry.createdAt} • {entry.user || "Legado"}</p><p>Principal: {money(entry.principal ?? entry.value)} • Juros: {money(entry.interest)} • Desconto: {money(entry.discount)}</p>{reversed ? <small>Estornada: {reversed.reason} • {reversed.user}</small> : <button className="outline-btn" onClick={() => { setModal({action:"reverse",record:modal.record}); setData({settlementId:entry.id,reason:""}); }}>Estornar esta baixa</button>}</article>; })}{Number(modal.record?._settlementOpening || (!modal.record?.settlementHistory?.length ? modal.record?.settledValue : 0)) > 0 && !(modal.record?.reversalHistory || []).some((item:ErpRecord) => item.settlementId === `LEGACY-${modal.record?.id}`) && <article><b>Saldo legado: {money(modal.record?._settlementOpening ?? modal.record?.settledValue)}</b><p>Baixa anterior à implantação do razão.</p><button className="outline-btn" onClick={() => {setModal({action:"reverse",record:modal.record});setData({settlementId:`LEGACY-${modal.record?.id}`,reason:""});}}>Estornar saldo legado</button></article>}{!modal.record?.settlementHistory?.length && <p>Não há baixas detalhadas. Saldos legados ficam identificados no razão e não podem ser apagados por edição.</p>}</div>}
      {["reverse","cancel"].includes(modal.action) && <label>Motivo obrigatório<textarea required value={data.reason || ""} onChange={event => field("reason",event.target.value)}/></label>}
      {modal.action === "dates" && <><label>Competência<input type="date" value={data.competenceDate} onChange={event => field("competenceDate",event.target.value)}/></label><label>Vencimento<input type="date" value={data.dueDate} onChange={event => field("dueDate",event.target.value)}/></label><label>Motivo<input value={data.reason} onChange={event => field("reason",event.target.value)}/></label></>}
      {modal.action === "invoice" && <label>Número da Nota Fiscal<input value={data.invoiceNumber || ""} onChange={event => field("invoiceNumber",event.target.value)}/></label>}
      {modal.action === "account" && <><label>Nome<input value={data.name || ""} onChange={event => field("name",event.target.value)}/></label><label>Tipo<select value={data.type} onChange={event => field("type",event.target.value)}>{["Caixa","Banco","Pix","Cartão"].map(value => <option key={value}>{value}</option>)}</select></label><label>Saldo inicial<CurrencyInput aria-label="Saldo inicial" value={Number(data.openingBalance || 0)} onValueChange={value => field("openingBalance",value)}/></label></>}
      {modal.action === "reconcile" && <><label>Referência no extrato<input value={data.reference || ""} onChange={event => field("reference",event.target.value)}/></label><label>Data da conciliação<input type="date" value={data.date} onChange={event => field("date",event.target.value)}/></label></>}
    </div>{notice && <p className="erp-card" role="alert">{notice}</p>}<div className="modal-actions"><button className="outline-btn" disabled={saving} onClick={closeModal}>Fechar</button>{modal.action !== "history" && <button className="primary-btn" disabled={saving} onClick={() => void submit()}><>{saving ? <><svg className="h-4 w-4 animate-spin shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/></svg>Salvando...</> : <><CheckCircle2 size={15}/>Confirmar no banco</>}</></button>}</div></div></div>}
  </section>;
}
